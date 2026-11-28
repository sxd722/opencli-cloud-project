/* The program workspace owns its requests; the classic composition stays in S. */
let mindDocument=null,mindSession=null,mindEpoch=0;
const mindActive=()=>$('#plannerMode').value==='mindstorms';
function mindPlanFile(){
  return mindDocument&&{v:8,source:mindDocument.source,inputs:{...mindDocument.inputs},selection:{...mindDocument.selection}};
}
function showMindMode(){
  const active=mindActive();
  document.body.classList.toggle('mind-active',active);$('#mindBoard').hidden=!active;
  if(mindSession){mindSession.controller.abort();mindSession=null}
  mindEpoch++;
  if(active&&mindDocument)startMind();
  else if(active)$('#mindResult').textContent='输入需求，或在「编辑并重放」中粘贴 Flow。';
  else $('#mindControls').replaceChildren();
}
function loadMind(file){
  const steps=Mindstorms.compile(file.source),inputs={},selection={};
  for(const s of steps){
    if(s.op==='input.number'&&Object.hasOwn(file.inputs||{},s.alias)&&(file.inputs[s.alias]===null||Number.isFinite(file.inputs[s.alias])))inputs[s.alias]=file.inputs[s.alias];
    if(s.kind==='table'&&typeof file.selection?.[s.alias]==='string')selection[s.alias]=file.selection[s.alias];
  }
  mindDocument={source:file.source,steps,inputs,selection};
  $('#plannerMode').value='mindstorms';showMindMode();closeDetail();renderModelPlan();
}
function startMind(){
  const doc=mindDocument,controller=new AbortController(),memo=new Map(),previous=new Map();
  const session={controller,busy:false,dirty:false};
  mindSession=session;
  async function fetchRows(id,args,signal){
    while(pendingLive>=4){signal.throwIfAborted();await new Promise(r=>setTimeout(r,30))}
    signal.throwIfAborted();pendingLive++;
    try{
      const res=await fetch('/api/opencli/run',{method:'POST',headers:{'Content-Type':'application/json'},signal,body:JSON.stringify({id,args})});
      const data=await res.json();if(!res.ok)throw Error(data.error||'读取失败');
      return data.rows;
    }finally{pendingLive--}
  }
  function read(id,args,signal){
    const key=JSON.stringify([id,args]);
    if(!memo.has(key))memo.set(key,fetchRows(id,args,signal));
    return memo.get(key);
  }
  const controls=$('#mindControls');controls.replaceChildren();
  for(const s of doc.steps.filter(s=>s.op==='input.number')){
    const label=document.createElement('label'),input=document.createElement('input');
    label.textContent=s.label;input.type='number';input.step='any';input.value=Object.hasOwn(doc.inputs,s.alias)?doc.inputs[s.alias]??'':s.initial;label.append(input);controls.append(label);
    input.oninput=()=>{doc.inputs[s.alias]=input.value===''?null:input.valueAsNumber;run()};
  }
  async function run(){
    if(session.busy){session.dirty=true;return}
    session.busy=true;
    try{
      do{
        session.dirty=false;
        $('#mindBoard').setAttribute('aria-busy','true');
        const result=await Mindstorms.evaluate(doc.steps,{read,previous,inputs:{...doc.inputs},selection:{...doc.selection},signal:controller.signal});
        if(mindSession!==session||session.dirty)continue;
        const el=$('#mindResult');el.replaceChildren();
        for(const s of doc.steps.filter(s=>s.op!=='input.number')){
          const final=s===doc.steps.at(-1),out=result.env.get(s.alias),section=document.createElement('section'),head=document.createElement('h3');
          head.textContent=final?'计算结果 · '+s.op:s.alias+' · '+s.op;section.append(head);
          if(final)el.prepend(section);else{const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent=s.alias+' · '+s.op+(Array.isArray(out)?' · '+out.length+' 条':'');details.append(summary,section);el.append(details)}
          if(final&&result.coverage.some(c=>c.errors.length))section.append('部分读取失败，结果只覆盖成功返回的记录。');
          if(!Array.isArray(out)){section.append(out==null?'无可用数值':String(out));continue}
          const current=out.find(r=>r.key===doc.selection[s.alias])||out[0];
          if(current)doc.selection[s.alias]=current.key;else delete doc.selection[s.alias];
          if(!out.length)section.append('无符合条件的记录');
          for(const r of out){
            const btn=document.createElement('button');btn.type='button';
            btn.setAttribute('aria-pressed',String(r===current));btn.dataset.row=s.alias;
            const keys=[...s.schema.keys()].filter(k=>r.data[k]!=null&&r.data[k]!=='');
            btn.textContent=keys.filter(k=>k!=='url').map(k=>k+' '+String(r.data[k])).join(' · ')||'记录';
            btn.onclick=()=>{doc.selection[s.alias]=r.key;run()};section.append(btn);
          }
        }
        $('#mindCoverage').textContent=result.coverage.map(c=>c.id+' · '+c.done+'/'+c.total+' 次读取成功'+(c.available==null?'':' · 上游 '+c.available+' 行')+' · 返回 '+c.rows+' 行'+(c.errors.length?' · '+c.errors[0]:'')).join('\n');
        if(outputFormat==='json')renderModelPlan();
      }while(session.dirty&&mindSession===session)
    }catch(e){if(!controller.signal.aborted)$('#mindResult').textContent=e.message}
    finally{session.busy=false;if(mindSession===session)$('#mindBoard').setAttribute('aria-busy','false')}
  }
  $('#mindResult').textContent='正在读取…';$('#mindCoverage').textContent='';run();
}
$('#plannerMode').addEventListener('change',()=>{
  showMindMode();$('#plannerIntent').hidden=true;$('#plannerTrace').hidden=true;$('#plannerStatus').textContent='';
});
$('#mindBack').onclick=()=>{$('#plannerMode').value='flow';$('#plannerMode').dispatchEvent(new Event('change'));$('#plannerStatus').textContent='已返回普通 Flow'};
$('#mindRetry').onclick=()=>{if(mindDocument)showMindMode()};
document.addEventListener('click',e=>{
  if(!mindActive()||!e.target.closest('#exportBtn'))return;
  e.stopImmediatePropagation();if(!mindDocument)return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(mindPlanFile(),null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='mindstorms-v8.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
},true);
