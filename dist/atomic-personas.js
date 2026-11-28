'use strict';
// Art-directed structures from the supplied Gemini prototype. The adapter below reads
// the current host graph and rows. Templates receive no executable model output.
const personaRender=(()=>{
const showXray=false;
const activeSheetTabs=Object.create(null);
const primaryTitle=r=>r?.displayTitle||r?.title||r?.name||r?.company||r?.symbol||r?.code||r?.station||r?.package||'—';
const secondaryMeta=r=>[r?.author||r?.creator,r?.license||r?.category,r?.date||r?.published].filter(Boolean).join(' · ');
function recordArt(m){
  const n=m.nodes.find(n=>componentRole(n)==='media');
  if(!n)return '';
  const src=liveArtwork(n.id,fusionRow(n));
  return src?'<img class="mv-poster" alt="" referrerpolicy="no-referrer" data-pending-src="'+esc(src)+'">':'';
}
function mediaSheet(m,group){
  const tabNodes=m.nodes;
  const activeNode=tabNodes.find(n=>n.id===activeSheetTabs[group])||tabNodes.find(n=>componentRole(n)==='media')||m.driver;
  return {tabNodes,activeNode,ar:fusionRow(activeNode)};
}
function extractUnifiedTelemetry(m){
  const driver=m.driver,dr=fusionRow(driver),dRows=fusionRows(driver);
  const others=m.nodes.filter(n=>n!==driver),chartNode=m.nodes.find(n=>componentRole(n)==='series');
  const series=chartNode?(chartNode.id==='npm.downloads'?fusionRows(chartNode).slice().sort((a,b)=>String(a.day).localeCompare(String(b.day))).map(r=>Number(r.downloads)):fusionRow(chartNode).values||[]):[];
  const isDownload=chartNode?.id==='npm.downloads';
  const detail=m.nodes.find(n=>componentRole(n)==='media');
  const film=detail?fusionRow(detail):{};
  const mediaMetric=film.rating!=null?'★ '+film.rating:film.duration||dr.duration||film.year||'';
  const ux={driverId:driver.id,driverSelected:driver.selected,appTitle:fusionTitle(dr,driver),eyebrow:C[driver.id].label,
    tabs:dRows.map((r,idx)=>({idx,label:r.code&&r.to?r.code+' · '+r.to:r.symbol||short(fusionTitle(r,driver),18)}))};
  const heroValue=m.kind==='media'?mediaMetric:isDownload&&series.length?series.at(-1).toLocaleString():String(dr.price??dr.temperature??dr.rating??(dr.departure?[dr.departure,dr.arrival].join(' → '):dr.downloads??dr.version??ux.appTitle));
  const heroDelta=m.kind==='media'?'':dr.changePercent!=null?String(dr.changePercent).replace(/%$/,'')+'%':dr.duration||dr.condition||'';
  const metricRows=others.flatMap(n=>{
    const rows=fusionRows(n);
    const choices=n.id==='12306.price'?rows.filter(r=>['商务座','一等座','二等座'].includes(r.seat)):C[n.id].kind==='index'?rows.slice(0,3):rows.slice(n.selected,n.selected+1);
    return choices.map(r=>({nodeId:n.id,idx:rows.indexOf(r),code:r.code||r.seat||r.symbol||n.id.split('.')[0],
      title:fusionTitle(r,n),val:r.seat?(r.currency==='CNY'?'¥':'')+String(r.price??'—'):String(r.price??r.downloads??r.temperature??r.rating??r.license??r.title??r.name??'—'),
      delta:r.changePercent!=null?String(r.changePercent).replace(/%$/,'')+'%':r.day||r.date||r.version||'',pos:Number(r.changePercent)>=0,abstract:fusionText(r)}));
  });
  return {ux,driver,dr,dRows,others,dc:C[driver.id],heroCode:dr.symbol||dr.code||dr.category||dr.name||driver.id.split('.')[0],heroValue,heroDelta,isPositive:Number(dr.changePercent)>=0,series,chartNode,metricRows};
}
function extractVersusPoles(m){
  const n=m.nodes.find(n=>n.id==='eastmoney.quote'),rows=fusionRows(n);
  const poles=m.pair.map(code=>{
    const idx=rows.findIndex(r=>String(r.symbol||r.code).toUpperCase()===code),r=rows[idx]||{};
    return {nodeId:n.id,idx,code,name:r.company||r.name||code,mainMetric:String(r.price??'—'),subMetric:r.changePercent!=null?String(r.changePercent).replace(/%$/,'')+'%':'—',pos:Number(r.changePercent)>=0};
  });
  const vals=poles.map(p=>Number(p.mainMetric)),total=vals[0]+vals[1];
  const ratio=total>0&&vals.every(Number.isFinite)&&rows[poles[0].idx]?.currency===rows[poles[1].idx]?.currency?Math.round(100*vals[0]/total):0;
  return {poleA:poles[0],poleB:poles[1],ratioA:ratio,};
}
    function renderVaporwavePolymorphic(skeleton, pack, groupIdx) {
      const t = extractUnifiedTelemetry(pack);
      const { ux, driver, dRows, others, dr, chartNode, series, metricRows } = t;
      const encodedSeries = esc(JSON.stringify(series));

      // S2: WANGAN MIDNIGHT HIGHWAY HUD (No Cassette! 3D Neon Highway + Showa Magnetic Ticket + Sunset Weather)
      if (skeleton === 'timeline') {
        const fromLabel = dr.from || t.heroCode || 'ORIGIN';
        const toLabel = dr.to || short(ux.appTitle, 8) || 'TERMINAL';
        const depTime = dr.departure || '—';
        const arrTime = dr.arrival || '—';
        return `<article class="ux-paradigm-root persona-vapor-card ${showXray ? 'show-xray' : ''}" data-host="${esc(groupIdx)}" style="--card-accent:#01CDFE;">
          <canvas data-persona-canvas="vapor-highway" class="absolute inset-0 w-full h-full pointer-events-none z-0"></canvas>
          <div class="relative z-10 p-5 flex flex-col justify-between min-h-[368px]">
            <header class="flex items-center justify-between gap-2">
              <div>
                <div class="font-vapor font-black text-xs tracking-[0.18em] text-cyan-300">WANGAN MIDNIGHT // ROUTE HUD</div>
                <div class="font-vapor font-extrabold text-[18px] text-white vapor-chromatic">${esc(fromLabel)} ⟶ ${esc(toLabel)}</div>
              </div>
              <div class="flex gap-1">
                ${ux.tabs.map(tab => `
                  <button type="button" data-select="${esc(ux.driverId)}" data-index="${tab.idx}" aria-pressed="${tab.idx===ux.driverSelected}"
                    class="px-2.5 py-1 rounded font-mono-tech text-[10.5px] font-bold border cursor-pointer ${
                      ux.driverSelected === tab.idx ? 'bg-pink-500 text-white border-cyan-300' : 'bg-indigo-950/80 text-cyan-200 border-cyan-400/35'
                    }">${esc(tab.label)}</button>`).join('')}
              </div>
            </header>

            <!-- Showa Magnetic Express Pass Floating Above Neon Highway -->
            <div role="button" tabindex="0" data-mv-detail="${esc(driver.id)}"
              class="p-region vapor-hud-panel p-3.5 my-2 border-l-4 border-l-pink-500 flex items-center justify-between gap-4">
              <span class="zone-xray-pill font-mono-tech">${esc(C[driver.id].command)}</span>
              <div>
                <div class="font-mono-tech text-[9.5px] text-pink-300">DEPARTURE GATE</div>
                <div class="font-vapor font-black text-[24px] text-white vapor-chromatic leading-none mt-0.5">${esc(depTime)}</div>
                <div class="text-[11px] text-cyan-200 mt-1">${esc(fromLabel)}</div>
              </div>
              <div class="flex-1 flex flex-col items-center">
                <span class="font-mono-tech text-[10px] px-2.5 py-0.5 rounded-full bg-pink-500/30 border border-pink-400 text-yellow-200 font-bold">
                  ${esc(dr.code || '—')} · ${esc(dr.duration || '—')}
                </span>
                <div class="w-full h-[2px] bg-gradient-to-r from-cyan-400 via-white to-pink-500 my-2 shadow-[0_0_10px_#01CDFE]"></div>
                <span class="font-mono-tech text-[9.5px] text-emerald-300">${esc(dr.seats || t.heroDelta)}</span>
              </div>
              <div class="text-right">
                <div class="font-mono-tech text-[9.5px] text-cyan-300">SUNSET ARRIVAL</div>
                <div class="font-vapor font-black text-[24px] text-yellow-200 vapor-chromatic leading-none mt-0.5">${esc(arrTime)}</div>
                <div class="text-[11px] text-pink-200 mt-1">${esc(toLabel)}</div>
              </div>
            </div>

            <!-- Highway Overhead Neon Waypoint Signs (Fares & Destination Weather) -->
            <div class="grid grid-cols-3 gap-2.5 mt-auto">
              ${metricRows.slice(0, 3).map((m, idx) => `
                <div role="button" tabindex="0" data-mv-detail="${esc(m.nodeId)}"
                  class="p-region rounded-xl bg-slate-950/80 border ${idx === 0 ? 'border-emerald-400/60' : 'border-pink-400/50'} p-2.5 backdrop-blur-md">
                  <span class="zone-xray-pill font-mono-tech">${esc(C[m.nodeId].command)}</span>
                  <div class="font-mono-tech text-[9px] text-cyan-300 uppercase">EXIT 0${idx + 1} · ${esc(m.code)}</div>
                  <div class="font-mono-tech font-extrabold text-[15px] text-white mt-0.5 truncate">${esc(m.val)}</div>
                  <div class="text-[10px] text-pink-200/85 truncate">${esc(m.title)}</div>
                </div>
              `).join('')}
            </div>
          </div>
        </article>`;
      }

      // S3: ARCADE 1P vs 2P FIGHTER SELECT & HP CLASH
      if (skeleton === 'versus') {
        const v = extractVersusPoles(pack);
        return `<article class="ux-paradigm-root persona-vapor-card ${showXray ? 'show-xray' : ''}" data-host="${esc(groupIdx)}" style="--card-accent:#FF2A85;">
          <canvas data-persona-canvas="vaporwave" data-values="${encodedSeries}" class="absolute inset-0 w-full h-full pointer-events-none z-0 opacity-65"></canvas>
          <div class="relative z-10 p-5 flex flex-col justify-between min-h-[360px]">
            <header class="flex items-center justify-between">
              <span class="font-vapor font-black text-xs px-2.5 py-1 rounded bg-pink-500 text-white shadow-[0_0_12px_#FF2A85]">1P CHALLENGER</span>
              <span class="font-vapor font-black text-sm tracking-[0.2em] text-yellow-300 vapor-chromatic">ARCADE VERSUS STAGE</span>
              <span class="font-vapor font-black text-xs px-2.5 py-1 rounded bg-cyan-400 text-slate-950 shadow-[0_0_12px_#01CDFE]">2P RIVAL</span>
            </header>

            <!-- Street Fighter KO Health Bars -->
            <div class="my-2 bg-slate-950/85 p-2.5 rounded-xl border border-white/25">
              <div class="flex items-center gap-2">
                <div class="flex-1 h-4 bg-slate-900 border border-pink-400 rounded-l overflow-hidden flex justify-end">
                  <div class="h-full bg-gradient-to-l from-yellow-300 to-pink-500" style="width:${v.ratioA}%"></div>
                </div>
                <span class="font-vapor font-black text-sm px-2 py-0.5 rounded bg-yellow-300 text-slate-950">KO</span>
                <div class="flex-1 h-4 bg-slate-900 border border-cyan-400 rounded-r overflow-hidden">
                  <div class="h-full bg-gradient-to-r from-yellow-300 to-cyan-400" style="width:${100 - v.ratioA}%"></div>
                </div>
              </div>
            </div>

            <!-- Dual Neon Portraits / Metrics -->
            <div class="grid grid-cols-2 gap-4 my-1 relative">
              <div role="button" tabindex="0" data-mv-detail="${esc(v.poleA.nodeId)}"
                class="p-region rounded-xl bg-pink-950/65 border-2 border-pink-400 p-3.5 shadow-[0_0_20px_rgba(255,42,133,0.35)]">
                <span class="zone-xray-pill font-mono-tech">${esc(C[v.poleA.nodeId].command)}</span>
                <div class="font-vapor font-black text-[20px] text-pink-300">${esc(v.poleA.code)}</div>
                <div class="text-[11px] text-white/80 truncate">${esc(v.poleA.name)}</div>
                <div class="font-mono-tech font-extrabold text-[24px] text-white vapor-chromatic mt-2">${esc(v.poleA.mainMetric)}</div>
                <div class="font-mono-tech text-xs font-bold text-yellow-300 mt-0.5">${esc(v.poleA.subMetric)}</div>
              </div>

              <div role="button" tabindex="0" data-mv-detail="${esc(v.poleB.nodeId)}"
                class="p-region rounded-xl bg-cyan-950/65 border-2 border-cyan-300 p-3.5 text-right shadow-[0_0_20px_rgba(1,205,254,0.35)]">
                <span class="zone-xray-pill font-mono-tech">${esc(C[v.poleB.nodeId].command)}</span>
                <div class="font-vapor font-black text-[20px] text-cyan-300">${esc(v.poleB.code)}</div>
                <div class="text-[11px] text-white/80 truncate">${esc(v.poleB.name)}</div>
                <div class="font-mono-tech font-extrabold text-[24px] text-white vapor-chromatic mt-2">${esc(v.poleB.mainMetric)}</div>
                <div class="font-mono-tech text-xs font-bold text-emerald-300 mt-0.5">${esc(v.poleB.subMetric)}</div>
              </div>
            </div>

            <footer class="font-mono-tech text-[10px] text-center text-cyan-200/85 tracking-widest uppercase">
              PRICE · ${esc(v.poleA.mainMetric)} : ${esc(v.poleB.mainMetric)}
            </footer>
          </div>
        </article>`;
      }

      // S4: RETRO PC-98 / MACINTOSH DESKTOP WINDOW OS (For Reading & Exploration!)
      if (skeleton === 'workspace') {
        const primaryDetail = others.find(n=>componentRole(n)==='document') || others[0] || driver;
        const detailRow = fusionRow(primaryDetail);
        return `<article class="ux-paradigm-root persona-vapor-card ${showXray ? 'show-xray' : ''}" style="width:590px;--card-accent:#01CDFE;" data-host="${esc(groupIdx)}">
          <div class="relative z-10 p-4 flex flex-col gap-3 min-h-[364px] bg-[#160B30]">
            <!-- Classic Retro OS Window Bar -->
            <div class="vapor-pc98-bar rounded-md text-white">
              <span>💾 NEC PC-9801 // OPENCLI_CODEX.EXE</span>
              <span class="font-mono-tech">640×400 CRT</span>
            </div>

            <div class="grid grid-cols-12 gap-3 flex-1">
              <!-- Left 3.5" Floppy File Tree -->
              <aside role="button" tabindex="0" data-mv-detail="${esc(driver.id)}"
                class="p-region col-span-5 vapor-pc98-win rounded-lg p-2.5 flex flex-col justify-between">
                <span class="zone-xray-pill font-mono-tech">${esc(C[driver.id].command)}</span>
                <div>
                  <div class="font-mono-tech text-[10px] text-pink-400 font-bold border-b border-pink-500/30 pb-1 mb-2">A:\\INDEX_DIR (${dRows.length})</div>
                  <div class="space-y-1.5">
                    ${dRows.map((r, idx) => `
                      <button type="button" data-select="${esc(driver.id)}" data-index="${idx}"
                        class="w-full text-left px-2 py-1.5 rounded font-mono-tech text-[10.5px] transition cursor-pointer ${
                          driver.selected === idx ? 'bg-cyan-400 text-slate-950 font-bold' : 'text-cyan-200 hover:bg-white/10'
                        }">
                        <div class="truncate">${driver.selected === idx ? '▶ ' : '  '}${esc(short(primaryTitle(r), 20))}</div>
                      </button>
                    `).join('')}
                  </div>
                </div>
                <div class="font-mono-tech text-[9px] text-pink-300/80 pt-2 border-t border-cyan-400/20">READY &gt; SELECT RECORD_</div>
              </aside>

              <!-- Right High-Contrast Phosphor Reader -->
              <div role="button" tabindex="0" data-mv-detail="${esc(primaryDetail.id)}"
                class="p-region col-span-7 vapor-pc98-win rounded-lg p-3.5 flex flex-col justify-between bg-[#090418]">
                <span class="zone-xray-pill font-mono-tech">${esc(C[primaryDetail.id].command)}</span>
                <div>
                  <div class="flex items-center justify-between font-mono-tech text-[10px] text-yellow-300 mb-1.5">
                    <span>DOC_VIEWER.TXT</span>
                    <span>${esc(detailRow.id || detailRow.category || 'UTF-8')}</span>
                  </div>
                  <h4 class="font-display font-bold text-[14px] text-cyan-200 leading-snug mb-2">${esc(primaryTitle(detailRow))}</h4>
                  <p class="font-mono-tech text-[11px] leading-relaxed text-emerald-200/90 line-clamp-4 m-0">
                    ${esc(fusionText(detailRow) || secondaryMeta(detailRow) || '—')}
                  </p>
                </div>
                <div class="grid grid-cols-2 gap-2 pt-2 border-t border-cyan-400/25">
                  ${metricRows.slice(0, 2).map(m => `
                    <div class="font-mono-tech text-[10px] text-pink-300 truncate">★ ${esc(m.code)}: <b class="text-white">${esc(m.val)}</b></div>
                  `).join('')}
                </div>
              </div>
            </div>
          </div>
        </article>`;
      }

      // S6: SHIBUYA LASERDISC / VINYL RECORD SLEEVE WITH JAPANESE OBI-STRIP
      if (skeleton === 'stack') {
        const {tabNodes,activeNode,ar}=mediaSheet(pack,groupIdx);

        return `<article class="ux-paradigm-root persona-vapor-card ${showXray ? 'show-xray' : ''}" data-host="${esc(groupIdx)}" style="--card-accent:#FF71CE;">
          <div class="relative z-10 flex min-h-[364px]">
            <!-- Iconic Japanese Obi-Strip (帯) on Left Spine -->
            <div class="vapor-obi-strip px-2 py-4 flex items-center justify-between text-[11px] flex-shrink-0">
              <span>渋谷レーザーディスク限定盤</span>
              <span class="font-mono-tech text-[10px]">STEREO · ${esc(t.heroCode)}</span>
            </div>

            <div class="flex-1 flex flex-col justify-between p-4 relative overflow-hidden">
              <div class="absolute inset-0 opacity-45 pointer-events-none">${recordArt(pack)}</div>
              <div class="absolute inset-0 bg-gradient-to-t from-[#120428] via-[#120428]/75 to-transparent pointer-events-none"></div>

              <div role="button" tabindex="0" data-mv-detail="${esc(driver.id)}" class="p-region relative z-10 flex items-start justify-between gap-2">
                <span class="zone-xray-pill font-mono-tech">${esc(C[driver.id].command)}</span>
                <div>
                  <span class="font-mono-tech text-[9.5px] px-2 py-0.5 rounded bg-cyan-400 text-slate-950 font-extrabold">LASERDISC ARCHIVE</span>
                  <h3 class="font-display font-extrabold text-[20px] text-white vapor-chromatic mt-1.5">${esc(primaryTitle(dr))}</h3>
                </div>
                <span class="font-mono-tech font-extrabold text-sm px-2.5 py-1 rounded-lg bg-pink-500 text-white shadow-[0_0_14px_#FF2A85]">${esc(t.heroValue)}</span>
              </div>

              <!-- Overlapping Polaroid / Neon Lyric Sheet Drawer -->
              <div class="relative z-10 vapor-hud-panel p-3.5 mt-auto">
                <div class="flex items-center gap-1.5 pb-2 mb-2 border-b border-cyan-400/30 overflow-x-auto">
                  ${tabNodes.map(tn => `
                    <button type="button" data-sheet-tab="${esc(groupIdx)}" data-node-id="${esc(tn.id)}" aria-pressed="${tn.id===activeNode.id}"
                      class="px-2.5 py-1 rounded-full font-mono-tech text-[10px] font-bold cursor-pointer transition ${
                        tn.id === activeNode.id ? 'bg-cyan-300 text-slate-950' : 'text-pink-200 hover:bg-white/10'
                      }">${esc(C[tn.id].label)}</button>
                  `).join('')}
                </div>
                <div role="button" tabindex="0" data-mv-detail="${esc(activeNode.id)}" class="p-region">
                  <span class="zone-xray-pill font-mono-tech">${esc(C[activeNode.id].command)}</span>
                  <div class="font-bold text-sm text-white line-clamp-2">${esc(primaryTitle(ar))}</div>
                  <div class="font-mono-tech text-[10.5px] text-cyan-300 mt-1">${esc(secondaryMeta(ar))}</div>
                </div>
              </div>
            </div>
          </div>
        </article>`;
      }

      // S1 (Hero) & S5 (Bento): Sports-Car Synth Dashboard / Cassette HUD
      return `<article class="ux-paradigm-root persona-vapor-card ${showXray ? 'show-xray' : ''}" data-host="${esc(groupIdx)}" style="--card-accent:#01CDFE;">
        <canvas data-persona-canvas="vaporwave" data-values="${encodedSeries}" class="absolute inset-0 w-full h-full pointer-events-none z-0"></canvas>
        <div class="relative z-10 p-5 flex flex-col justify-between min-h-[360px]">
          <header class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-2">
              <span class="font-vapor font-black text-[22px] italic text-pink-400 vapor-chromatic leading-none">${skeleton === 'bento' ? 'S5' : 'S1'}</span>
              <div>
                <div class="font-vapor font-extrabold text-[13px] tracking-wider uppercase text-white vapor-chromatic">${skeleton === 'bento' ? 'SYNTH COCKPIT MATRIX' : 'CITY POP HERO STREAM'}</div>
                <div class="font-mono-tech text-[10px] text-cyan-300/90">${esc(ux.eyebrow)} · FM 88.4</div>
              </div>
            </div>
            <div class="flex items-center gap-1 flex-wrap justify-end">
              ${ux.tabs.map(tab => `
                <button type="button" data-select="${esc(ux.driverId)}" data-index="${tab.idx}" aria-pressed="${tab.idx===ux.driverSelected}"
                  class="px-2.5 py-1 rounded-md font-mono-tech text-[10.5px] font-bold transition cursor-pointer border ${
                    ux.driverSelected === tab.idx
                      ? 'bg-pink-500 text-white border-cyan-300 shadow-[0_0_14px_rgba(255,42,133,0.8)]'
                      : 'bg-indigo-950/75 text-cyan-200 border-cyan-400/35 hover:border-pink-400'
                  }">${esc(tab.label)}</button>`).join('')}
            </div>
          </header>

          <div class="grid grid-cols-12 gap-4 items-center my-3">
            <div role="button" tabindex="0" data-mv-detail="${esc(driver.id)}" class="p-region col-span-5 flex flex-col items-center justify-center py-2">
              <span class="zone-xray-pill font-mono-tech">${esc(C[driver.id].command)}</span>
              <div class="cassette-shell w-[188px] h-[118px] rounded-xl p-2.5 flex flex-col justify-between border border-white/60 relative">
                <div class="bg-indigo-950/90 rounded-md px-2 py-1 flex items-center justify-between border border-pink-400/40">
                  <span class="font-vapor text-[8.5px] font-bold text-pink-300 truncate">${esc(t.heroCode)} // A-SIDE</span>
                  <span class="font-mono-tech text-[8px] text-cyan-300">CrO2</span>
                </div>
                <div class="mx-2 my-1 h-11 rounded-lg bg-slate-950/85 border border-cyan-300/45 flex items-center justify-around px-2">
                  <div class="w-7 h-7 rounded-full border-2 border-cyan-300 border-dashed grid place-items-center reel-spin"><span class="w-2.5 h-2.5 rounded-full bg-pink-400"></span></div>
                  <div class="w-9 h-4 rounded bg-gradient-to-r from-pink-500/40 via-cyan-400/30 to-pink-500/40 border border-white/20"></div>
                  <div class="w-7 h-7 rounded-full border-2 border-pink-300 border-dashed grid place-items-center reel-spin"><span class="w-2.5 h-2.5 rounded-full bg-cyan-300"></span></div>
                </div>
                <div class="flex items-center justify-between text-[8.5px] font-mono-tech text-slate-950 font-bold px-1">
                  <span class="truncate">${esc(short(ux.appTitle, 14))}</span><span>HI-FI</span>
                </div>
              </div>
            </div>

            <div role="button" tabindex="0" data-mv-detail="${esc((chartNode || driver).id)}" class="p-region col-span-7 vapor-hud-panel p-3.5 flex flex-col justify-between min-h-[184px]">
              <span class="zone-xray-pill font-mono-tech">${esc(C[(chartNode || driver).id].command)}</span>
              <div class="flex items-baseline justify-between gap-2 border-b border-cyan-400/25 pb-2">
                <div class="flex items-baseline gap-1.5 min-w-0">
                  <span class="font-vapor font-bold text-xs text-cyan-300">${esc(t.heroCode)}</span>
                  <span class="font-mono-tech font-extrabold text-[19px] text-white vapor-chromatic truncate">${esc(t.heroValue)}</span>
                </div>
                <span class="font-mono-tech font-bold text-xs ${t.isPositive ? 'text-emerald-300' : 'text-rose-400'}">${esc(t.heroDelta)}</span>
              </div>
              <div class="h-[88px] w-full my-1.5 relative">
                ${series.length>1?'<canvas data-persona-canvas="vapor-hud" data-values="'+encodedSeries+'" class="w-full h-full block"></canvas>':'<div class="mv-excerpt">'+esc(fusionText(dr)||ux.appTitle)+'</div>'}
              </div>
              <div class="text-center font-vapor text-[9.5px] tracking-[0.2em] text-cyan-200/90 uppercase">SOUND &amp; BEAT · LIVE TELEMETRY</div>
            </div>
          </div>

          <div class="grid ${skeleton === 'bento' && metricRows.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'} gap-2 pt-2 border-t border-pink-400/25">
            ${metricRows.slice(0, skeleton === 'bento' ? 3 : 2).map(m => `
              <div role="button" tabindex="0" data-mv-detail="${esc(m.nodeId)}"
                class="p-region rounded-lg bg-indigo-950/75 border border-pink-400/35 px-2.5 py-1.5 flex items-center justify-between gap-2 hover:border-cyan-300 transition">
                <span class="zone-xray-pill font-mono-tech">${esc(C[m.nodeId].command)}</span>
                <div class="min-w-0">
                  <span class="font-mono-tech text-[9px] text-pink-300 font-bold block">${esc(m.code)}</span>
                  <span class="text-[11px] text-white/95 font-medium truncate block">${esc(m.title)}</span>
                </div>
                <span class="font-mono-tech text-[11px] font-bold text-cyan-300 flex-shrink-0">${esc(m.val)}</span>
              </div>
            `).join('')}
          </div>
        </div>
      </article>`;
    }

    // =========================================================================
    // 02. PERSONA 5 COMIC POLYMORPHIC RENDERER (Dynamic Entity Poses + 6 Skeletons!)
    // =========================================================================
    function renderPersona5Polymorphic(skeleton, pack, groupIdx) {
      const t = extractUnifiedTelemetry(pack);
      const { ux, driver, dRows, others, dr, metricRows } = t;

      // S2: TOKYO METRO HEIST ROUTE MAP (Leaping Phantom across Top Border + Punched Commuter Ticket!)
      if (skeleton === 'timeline') {
        const fromSt = dr.from || t.heroCode || '—';
        const toSt = dr.to || '—';
        return `<div class="persona-p5-stage-pad">
          <article class="ux-paradigm-root persona-p5-card ${showXray ? 'show-xray' : ''}" data-host="${esc(groupIdx)}" style="--card-accent:#E60012;">
            <canvas data-persona-canvas="persona" class="absolute inset-0 w-full h-full pointer-events-none z-0"></canvas>
            <!-- Grappling-Hook Leaping Phantom Silhouette Vaulting Across the Top Frame -->
            <svg class="absolute -top-9 right-6 w-44 h-24 z-30 pointer-events-none drop-shadow-[4px_5px_0_#09090B]" viewBox="0 0 200 100" aria-hidden="true">
              <line x1="0" y1="95" x2="185" y2="12" stroke="#FFE600" stroke-width="3.5" stroke-dasharray="6 4"/>
              <polygon points="85,22 128,8 118,32 165,24 134,48 158,68 112,58 76,84 92,48 56,42" fill="#09090B" stroke="#FFFFFF" stroke-width="3"/>
              <path d="M122,26 C155,14 178,28 196,10 C184,36 162,40 132,38 Z" fill="#E60012" stroke="#09090B" stroke-width="2.5"/>
            </svg>

            <div class="relative z-10 p-5 flex flex-col justify-between min-h-[356px]">
              <div class="flex items-center justify-between gap-2">
                <div class="bg-zinc-950 text-white px-3 py-1.5 border-2 border-white shadow-[4px_4px_0_#FFE600] -rotate-1">
                  <span class="font-comic text-[20px] text-yellow-300">METRO INFILTRATION ROUTE</span>
                </div>
                <div class="flex gap-1.5 pr-28">
                  ${ux.tabs.map((tab, i) => `
                    <button type="button" data-select="${esc(ux.driverId)}" data-index="${tab.idx}" aria-pressed="${tab.idx===ux.driverSelected}"
                      class="p5-ransom-tab ${ux.driverSelected === tab.idx ? 'active' : ''}"
                      style="background:${i % 2 === 0 ? '#FFFFFF' : '#FFE600'}">${esc(tab.label)}</button>`).join('')}
                </div>
              </div>

              <!-- Jagged Tokyo Subway Line Connecting Origin -> Destination -->
              <div role="button" tabindex="0" data-mv-detail="${esc(driver.id)}"
                class="p-region p5-shard-panel p-4 my-2 relative">
                <span class="zone-xray-pill font-mono-tech">${esc(C[driver.id].command)}</span>
                <div class="flex items-center justify-between gap-3">
                  <div>
                    <span class="bg-zinc-950 text-white font-mono-tech text-[9.5px] px-2 py-0.5 font-bold">START STATION</span>
                    <div class="font-display font-black text-[20px] text-zinc-950 mt-1">${esc(fromSt)}</div>
                    <div class="font-comic text-[28px] text-red-600 leading-none">${esc(dr.departure || '—')}</div>
                  </div>
                  <div class="flex-1 px-2 flex flex-col items-center">
                    <span class="bg-yellow-300 border-2 border-zinc-950 px-2.5 py-0.5 font-mono-tech font-black text-xs rotate-[-2deg]">
                      🚄 ${esc(dr.code || '—')} · ${esc(dr.duration || '—')}
                    </span>
                    <svg viewBox="0 0 180 28" class="w-full h-7 my-1">
                      <polyline points="4,16 55,6 98,22 145,8 174,14" fill="none" stroke="#09090B" stroke-width="7" stroke-linecap="square"/>
                      <polyline points="4,16 55,6 98,22 145,8 174,14" fill="none" stroke="#E60012" stroke-width="3"/>
                    </svg>
                    <span class="font-mono-tech text-[10px] font-black text-zinc-800">${esc(dr.seats || '—')}</span>
                  </div>
                  <div class="text-right">
                    <span class="bg-red-600 text-white font-mono-tech text-[9.5px] px-2 py-0.5 font-bold">TARGET PALACE</span>
                    <div class="font-display font-black text-[20px] text-zinc-950 mt-1">${esc(toSt)}</div>
                    <div class="font-comic text-[28px] text-zinc-950 leading-none">${esc(dr.arrival || '—')}</div>
                  </div>
                </div>
              </div>

              <!-- Punched Commuter Coupons & Weather Comic SFX -->
              <div class="grid grid-cols-3 gap-2.5 items-end">
                ${metricRows.slice(0, 3).map((m, idx) => `
                  <div role="button" tabindex="0" data-mv-detail="${esc(m.nodeId)}"
                    class="p-region p5-shard-panel p-2.5 ${idx % 2 === 0 ? '-rotate-1' : 'rotate-1'}">
                    <span class="zone-xray-pill font-mono-tech">${esc(C[m.nodeId].command)}</span>
                    <div class="font-mono-tech text-[9.5px] font-black text-red-600">${esc(m.code)}</div>
                    <div class="font-comic text-[20px] text-zinc-950 leading-tight">${esc(m.val)}</div>
                    <div class="text-[10.5px] font-bold text-zinc-700 truncate">${esc(m.title)}</div>
                  </div>
                `).join('')}
              </div>
            </div>
          </article>
        </div>`;
      }

      // S3: ALL-OUT BOSS CLASH WITH DRAMATIC HORIZONTAL EYE CUT-IN!
      if (skeleton === 'versus') {
        const v = extractVersusPoles(pack);
        return `<div class="persona-p5-stage-pad">
          <article class="ux-paradigm-root persona-p5-card ${showXray ? 'show-xray' : ''}" data-host="${esc(groupIdx)}" style="--card-accent:#FFE600;">
            <canvas data-persona-canvas="persona" class="absolute inset-0 w-full h-full pointer-events-none z-0"></canvas>
            <div class="relative z-10 p-5 flex flex-col justify-between min-h-[356px]">
              <!-- Top Pole A vs Pole B Shards -->
              <div class="grid grid-cols-2 gap-4">
                <div role="button" tabindex="0" data-mv-detail="${esc(v.poleA.nodeId)}" class="p-region p5-shard-panel p-3.5 -rotate-2">
                  <span class="zone-xray-pill font-mono-tech">${esc(C[v.poleA.nodeId].command)}</span>
                  <span class="bg-red-600 text-white font-comic text-xs px-2 py-0.5">CHALLENGER // 01</span>
                  <div class="font-comic text-[28px] text-zinc-950 leading-none mt-1">${esc(v.poleA.code)}</div>
                  <div class="font-mono-tech font-black text-[20px] text-red-600 mt-1">${esc(v.poleA.mainMetric)}</div>
                  <div class="font-mono-tech text-xs font-bold text-zinc-800">${esc(v.poleA.subMetric)}</div>
                </div>

                <div role="button" tabindex="0" data-mv-detail="${esc(v.poleB.nodeId)}" class="p-region bg-zinc-950 text-white border-[3.5px] border-white p-3.5 rotate-2 shadow-[6px_6px_0_#FFE600] text-right">
                  <span class="zone-xray-pill font-mono-tech">${esc(C[v.poleB.nodeId].command)}</span>
                  <span class="bg-yellow-300 text-zinc-950 font-comic text-xs px-2 py-0.5">RIVAL // 02</span>
                  <div class="font-comic text-[28px] text-white leading-none mt-1">${esc(v.poleB.code)}</div>
                  <div class="font-mono-tech font-black text-[20px] text-yellow-300 mt-1">${esc(v.poleB.mainMetric)}</div>
                  <div class="font-mono-tech text-xs font-bold text-emerald-400">${esc(v.poleB.subMetric)}</div>
                </div>
              </div>

              <!-- Iconic Manga Eye Cut-In Slash Across Full Frame -->
              <div class="p5-eye-cutin -mx-6 px-6 py-2.5 my-2 flex items-center justify-between relative overflow-hidden">
                <svg viewBox="0 0 220 42" class="w-44 h-9 flex-shrink-0" aria-hidden="true">
                  <polygon points="8,24 68,6 195,14 156,36 42,34" fill="#FFFFFF"/>
                  <polygon points="86,10 124,10 116,33 78,33" fill="#09090B"/>
                  <circle cx="102" cy="21" r="7" fill="#E60012"/>
                  <circle cx="99" cy="18" r="2.5" fill="#FFFFFF"/>
                </svg>
                <div class="font-comic text-[28px] text-yellow-300 tracking-wider drop-shadow-[3px_3px_0_#E60012]">
                  ${esc(v.poleA.subMetric)} vs ${esc(v.poleB.subMetric)}
                </div>
              </div>

              <div class="bg-white border-[3px] border-zinc-950 px-3.5 py-2 flex items-center justify-between shadow-[5px_5px_0_#09090B]">
                <span class="font-comic text-lg text-red-600">${esc(v.poleA.code)} / ${esc(v.poleB.code)}</span>
                <span class="font-mono-tech text-xs font-black text-zinc-900">PRICE · ${esc(v.poleA.mainMetric)} : ${esc(v.poleB.mainMetric)}</span>
              </div>
            </div>
          </article>
        </div>`;
      }

      // S4: PROSECUTOR INTERROGATION CONFIDENTIAL DOSSIER (Cream Paper + Red Marker Circles for High Readability!)
      if (skeleton === 'workspace') {
        const primaryDetail = others.find(n=>componentRole(n)==='document') || others[0] || driver;
        const detailRow = fusionRow(primaryDetail);
        return `<div class="persona-p5-stage-pad">
          <article class="ux-paradigm-root persona-p5-card ${showXray ? 'show-xray' : ''}" style="width:592px;background:#27272A;" data-host="${esc(groupIdx)}">
            <div class="relative z-10 p-4 grid grid-cols-12 gap-3.5 min-h-[360px]">
              <!-- Left Manila Evidence Folder with Paperclip -->
              <aside role="button" tabindex="0" data-mv-detail="${esc(driver.id)}"
                class="p-region col-span-5 p5-dossier-folder p-3 -rotate-1 flex flex-col justify-between">
                <span class="zone-xray-pill font-mono-tech">${esc(C[driver.id].command)}</span>
                <div>
                  <div class="inline-block bg-red-600 text-white font-comic text-sm px-2.5 py-0.5 border-2 border-zinc-950 -rotate-2 mb-2">
                    TOP SECRET // EVIDENCE
                  </div>
                  <div class="space-y-1.5">
                    ${dRows.map((r, idx) => `
                      <button type="button" data-select="${esc(driver.id)}" data-index="${idx}"
                        class="w-full text-left p-2 border-2 border-zinc-950 transition cursor-pointer ${
                          driver.selected === idx ? 'bg-zinc-950 text-yellow-300 shadow-[3px_3px_0_#E60012]' : 'bg-[#EFE5CE] text-zinc-950 hover:bg-white'
                        }">
                        <div class="font-bold text-[11px] line-clamp-2">${esc(primaryTitle(r))}</div>
                      </button>
                    `).join('')}
                  </div>
                </div>
                <div class="font-mono-tech text-[9.5px] font-black text-zinc-800 uppercase">CASE FILE #${esc(t.heroCode)}</div>
              </aside>

              <!-- Right Cream Investigation Sheet with Red Marker Annotations -->
              <div role="button" tabindex="0" data-mv-detail="${esc(primaryDetail.id)}"
                class="p-region col-span-7 p5-dossier-page p-4 rotate-[0.6deg] flex flex-col justify-between relative">
                <span class="zone-xray-pill font-mono-tech">${esc(C[primaryDetail.id].command)}</span>
                <div>
                  <div class="flex items-center justify-between border-b-2 border-zinc-950 pb-1.5 mb-2">
                    <span class="font-mono-tech text-[10px] font-black text-red-600">INTERROGATION TRANSCRIPT</span>
                    <span class="px-2 py-0.5 border-2 border-red-600 text-red-600 font-comic text-xs rotate-[-4deg]">DOSSIER</span>
                  </div>
                  <h4 class="font-display font-black text-[15px] text-zinc-950 leading-snug mb-2 underline decoration-red-600 decoration-2 underline-offset-4">
                    ${esc(primaryTitle(detailRow))}
                  </h4>
                  <p class="font-editorial text-[12px] leading-relaxed text-zinc-800 line-clamp-4 m-0">
                    ${esc(fusionText(detailRow) || secondaryMeta(detailRow))}
                  </p>
                </div>
                <div class="flex items-center justify-between pt-2 border-t-2 border-dashed border-zinc-300">
                  ${metricRows.slice(0, 2).map(m => `
                    <span class="font-mono-tech text-[10.5px] font-black bg-yellow-200 px-2 py-0.5 border border-zinc-950">${esc(m.code)}: ${esc(m.val)}</span>
                  `).join('')}
                </div>
              </div>
            </div>
          </article>
        </div>`;
      }

      // S6: SHIBUYA PUNK ZINE & MANGA SPEECH-BUBBLE WALL
      if (skeleton === 'stack') {
        const {tabNodes,activeNode,ar}=mediaSheet(pack,groupIdx);

        return `<div class="persona-p5-stage-pad">
          <article class="ux-paradigm-root persona-p5-card ${showXray ? 'show-xray' : ''}" data-host="${esc(groupIdx)}">
            <canvas data-persona-canvas="persona" class="absolute inset-0 w-full h-full pointer-events-none z-0"></canvas>
            <div class="relative z-10 p-5 flex flex-col justify-between min-h-[356px]">
              <div role="button" tabindex="0" data-mv-detail="${esc(driver.id)}" class="p-region p5-shard-panel p-3.5 -rotate-1 flex items-center gap-3.5">
                <span class="zone-xray-pill font-mono-tech">${esc(C[driver.id].command)}</span>
                <div class="w-20 h-20 border-[3px] border-zinc-950 overflow-hidden flex-shrink-0">${recordArt(pack)}</div>
                <div class="min-w-0 flex-1">
                  <span class="bg-zinc-950 text-yellow-300 font-comic text-xs px-2 py-0.5">SHIBUYA STREET ZINE</span>
                  <h3 class="font-display font-black text-[18px] text-zinc-950 truncate mt-1">${esc(primaryTitle(dr))}</h3>
                  <div class="font-comic text-xl text-red-600">${esc(t.heroValue)}</div>
                </div>
              </div>

              <!-- Ransom Tab Switcher -->
              <div class="flex items-center gap-2 my-2 flex-wrap">
                ${tabNodes.map((tn, i) => `
                  <button type="button" data-sheet-tab="${esc(groupIdx)}" data-node-id="${esc(tn.id)}" aria-pressed="${tn.id===activeNode.id}"
                    class="p5-ransom-tab ${tn.id === activeNode.id ? 'active' : ''}"
                    style="background:${i % 2 === 0 ? '#FFE600' : '#FFFFFF'}">${esc(C[tn.id].label)}</button>
                `).join('')}
              </div>

              <!-- Manga Speech Bubble Comment Box -->
              <div role="button" tabindex="0" data-mv-detail="${esc(activeNode.id)}" class="p-region p5-speech-bubble p-4">
                <span class="zone-xray-pill font-mono-tech">${esc(C[activeNode.id].command)}</span>
                <div class="font-mono-tech text-[10px] font-black text-red-600 uppercase">💬 PHANTOM BUZZ // ${esc(C[activeNode.id].command)}</div>
                <div class="font-display font-black text-[14px] text-zinc-950 mt-1 line-clamp-2">“${esc(primaryTitle(ar))}”</div>
                <div class="font-mono-tech text-[11px] font-bold text-zinc-600 mt-1">${esc(secondaryMeta(ar))}</div>
              </div>
            </div>
          </article>
        </div>`;
      }

      // S1 & S5 Default: Breakout Phantom Entity + Calling Card Slash
      const cardsToShow = metricRows.length ? metricRows.slice(0, 2) : [{
        nodeId: driver.id, idx: 0, code: t.heroCode, title: ux.appTitle, val: t.heroValue, delta: t.heroDelta
      }];
      return `<div class="persona-p5-stage-pad">
        <article class="ux-paradigm-root persona-p5-card ${showXray ? 'show-xray' : ''}" data-host="${esc(groupIdx)}" style="--card-accent:#E60012;">
          <canvas data-persona-canvas="persona" class="absolute inset-0 w-full h-full pointer-events-none z-0"></canvas>
          <svg class="absolute inset-0 w-full h-full pointer-events-none z-[1]" viewBox="0 0 552 356" preserveAspectRatio="none" aria-hidden="true">
            <polygon points="215,0 395,0 355,148 412,162 318,356 155,356 228,195 178,180" fill="#FFFFFF" stroke="#09090B" stroke-width="5"/>
            <polygon points="205,0 242,0 196,138 242,148 162,356 132,356 196,174 156,164" fill="#09090B"/>
          </svg>
          <svg class="p5-entity-breakout" viewBox="0 0 230 410" aria-hidden="true">
            <polygon points="118,12 145,68 218,36 178,105 228,142 172,175 215,248 145,232 128,312 88,242 22,268 62,192 12,145 74,118 42,45 102,75" fill="#FFFFFF" stroke="#09090B" stroke-width="5"/>
            <path d="M132 138 C178 112, 216 128, 228 96 C218 148, 192 166, 226 194 C184 196, 162 182, 136 168 Z" fill="#E60012" stroke="#09090B" stroke-width="4.5"/>
            <path d="M98 46 L116 14 L126 44 L158 22 L146 58 L178 52 L154 82 L172 98 L146 106 L158 148 L198 188 L176 296 L142 308 L152 226 L108 244 L76 305 L54 272 L86 196 L64 152 L92 114 L68 94 L90 74 L72 42 Z" fill="#09090B" stroke="#FFFFFF" stroke-width="3"/>
            <polygon points="94,82 146,74 138,98 118,96 112,104 90,96" fill="#FFFFFF" stroke="#09090B" stroke-width="2.5"/>
            <polygon points="118,84 142,78 134,89 116,90" fill="#00F0FF"/>
            <polygon points="96,154 146,42 136,198 88,186" fill="#E60012" stroke="#FFFFFF" stroke-width="2.5"/>
            <polygon points="18,224 226,156 218,172 24,236" fill="#FFFFFF" stroke="#09090B" stroke-width="3.5"/>
          </svg>

          <div class="relative z-10 p-5 pr-[155px] flex flex-col justify-between min-h-[356px]">
            <div class="flex items-start justify-between gap-2 flex-wrap">
              <div class="bg-zinc-950 text-white px-3 py-1.5 border-2 border-white shadow-[4px_4px_0_#09090B] -rotate-2">
                <div class="font-comic text-[20px] leading-none text-red-500">${skeleton === 'bento' ? 'S5' : 'S1'} <span class="text-white">CALLING CARD</span></div>
                <div class="font-mono-tech text-[9px] tracking-widest text-zinc-300 uppercase">${esc(ux.appTitle)}</div>
              </div>
              <div class="flex items-center gap-1.5 flex-wrap">
                ${ux.tabs.map((tab, idx) => `
                  <button type="button" data-select="${esc(ux.driverId)}" data-index="${tab.idx}" aria-pressed="${tab.idx===ux.driverSelected}"
                    class="p5-ransom-tab ${ux.driverSelected === tab.idx ? 'active' : ''}"
                    style="background:${idx % 2 === 0 ? '#FFFFFF' : '#FFE600'}; color:#09090B;">${esc(tab.label)}</button>`).join('')}
              </div>
            </div>

            <div class="grid grid-cols-12 gap-3 items-center my-2">
              <div role="button" tabindex="0" data-mv-detail="${esc(driver.id)}" class="p-region col-span-6 p5-shard-panel p-3 -rotate-2 relative">
                <span class="zone-xray-pill font-mono-tech">${esc(C[driver.id].command)}</span>
                <div class="flex items-center justify-between">
                  <span class="bg-red-600 text-white font-comic text-xs px-2 py-0.5 skew-x-[-10deg]">TAKE YOUR DATA</span>
                  <span class="font-mono-tech text-[10px] font-black text-zinc-900">${esc(t.heroCode)}</span>
                </div>
                <div class="font-comic text-[32px] leading-none text-zinc-950 mt-1.5">${esc(t.heroValue)}</div>
                <div class="inline-block mt-1 px-2 py-0.5 bg-zinc-950 text-emerald-400 font-mono-tech text-xs font-extrabold skew-x-[-8deg]">${esc(t.heroDelta)}</div>
              </div>
              <div class="col-span-6 space-y-2.5 pl-1">
                ${cardsToShow.map((m, idx) => `
                  <div role="button" tabindex="0" data-mv-detail="${esc(m.nodeId)}" class="p-region p5-shard-panel p-2.5 ${idx === 0 ? 'rotate-1' : '-rotate-1'}">
                    <span class="zone-xray-pill font-mono-tech">${esc(C[m.nodeId].command)}</span>
                    <div class="flex items-center justify-between text-[10px] font-mono-tech font-black text-red-600">
                      <span>⚡ ${esc(m.code)}</span><span class="text-emerald-700">${esc(m.delta)}</span>
                    </div>
                    <div class="font-display font-black text-[13px] text-zinc-950 truncate mt-0.5">${esc(m.title)}</div>
                    <div class="font-mono-tech font-extrabold text-[15px] text-zinc-900">${esc(m.val)}</div>
                  </div>`).join('')}
              </div>
            </div>

            <div class="flex items-end justify-between gap-3 pt-1">
              <div class="bg-white border-[3.5px] border-zinc-950 px-3 py-1 shadow-[5px_5px_0_#09090B] -rotate-6 -ml-3">
                <span class="font-comic text-[26px] leading-none text-zinc-950">CRASH!!</span>
              </div>
              ${others[0] ? `
                <div role="button" tabindex="0" data-mv-detail="${esc(others[others.length - 1].id)}"
                  class="p-region flex-1 bg-zinc-950 text-white border-2 border-white px-3 py-1.5 skew-x-[-6deg] shadow-[4px_4px_0_#FFE600]">
                  <span class="zone-xray-pill font-mono-tech">${esc(C[others[others.length - 1].id].command)}</span>
                  <div class="font-mono-tech text-[9px] text-yellow-300 font-bold uppercase">CHAIN // ${esc(C[others[others.length - 1].id].command)}</div>
                  <div class="text-xs font-bold truncate">${esc(fusionTitle(fusionRow(others.at(-1)),others.at(-1)))}</div>
                </div>` : ''}
            </div>
          </div>
        </article>
      </div>`;
    }

    // =========================================================================
    // 03. KUUVAHKI / NORDIC AURORA POLYMORPHIC RENDERER (Adapts across S1~S6!)
    // =========================================================================
    function renderAuroraPolymorphic(skeleton, pack, groupIdx) {
      const t = extractUnifiedTelemetry(pack);
      const { ux, driver, dRows, others, dr, chartNode, series, metricRows } = t;
      const encodedSeries = esc(JSON.stringify(series));

      // S2: POLAR GEODESIC TRAJECTORY (Curved Horizon + Glowing Aurora Particle Arc from Origin to Dest!)
      if (skeleton === 'timeline') {
        const fromSt = dr.from || t.heroCode || 'ORIGIN';
        const toSt = dr.to || '—';
        return `<article class="ux-paradigm-root persona-aurora-card ${showXray ? 'show-xray' : ''}" data-host="${esc(groupIdx)}" style="--card-accent:#34D399;">
          <canvas data-persona-canvas="aurora-geodesic" class="absolute inset-0 w-full h-full pointer-events-none z-0"></canvas>
          <div class="relative z-10 p-5 flex flex-col justify-between min-h-[364px]">
            <header class="flex items-center justify-between">
              <div>
                <div class="font-mono-tech text-[10px] tracking-[0.18em] text-cyan-300 uppercase">POLAR GEODESIC TRAJECTORY</div>
                <div class="font-display font-extrabold text-[18px] text-white aurora-glow-text">${esc(fromSt)} ↝ ${esc(toSt)}</div>
              </div>
              <div class="flex gap-1.5">
                ${ux.tabs.map(tab => `
                  <button type="button" data-select="${esc(ux.driverId)}" data-index="${tab.idx}" aria-pressed="${tab.idx===ux.driverSelected}"
                    class="px-3 py-1 rounded-full font-mono-tech text-[10.5px] border cursor-pointer ${
                      ux.driverSelected === tab.idx ? 'bg-emerald-400/25 border-emerald-300 text-white' : 'bg-slate-900/60 border-white/15 text-slate-300'
                    }">${esc(tab.label)}</button>`).join('')}
              </div>
            </header>

            <!-- Origin & Destination Magnetic Nodes Anchored to Geodesic Arc -->
            <div role="button" tabindex="0" data-mv-detail="${esc(driver.id)}" class="p-region flex items-center justify-between my-auto py-6 px-3">
              <span class="zone-xray-pill font-mono-tech">${esc(C[driver.id].command)}</span>
              <div class="aurora-glass-pod px-4 py-3">
                <div class="font-mono-tech text-[9.5px] text-cyan-300">ORIGIN NODE</div>
                <div class="font-display font-bold text-base text-white">${esc(fromSt)}</div>
                <div class="font-mono-tech font-extrabold text-[22px] text-emerald-300">${esc(dr.departure || '—')}</div>
              </div>
              <div class="text-center px-3">
                <span class="font-mono-tech text-xs font-bold px-3 py-1 rounded-full bg-emerald-400/15 border border-emerald-300/40 text-emerald-200">
                  ${esc(dr.code || '—')} · ${esc(dr.duration || '—')}
                </span>
              </div>
              <div class="aurora-glass-pod px-4 py-3 text-right">
                <div class="font-mono-tech text-[9.5px] text-emerald-300">DESTINATION ORB</div>
                <div class="font-display font-bold text-base text-white">${esc(toSt)}</div>
                <div class="font-mono-tech font-extrabold text-[22px] text-cyan-300">${esc(dr.arrival || '—')}</div>
              </div>
            </div>

            <div class="grid grid-cols-3 gap-2.5">
              ${metricRows.slice(0, 3).map(m => `
                <div role="button" tabindex="0" data-mv-detail="${esc(m.nodeId)}" class="p-region aurora-glass-pod p-2.5">
                  <span class="zone-xray-pill font-mono-tech">${esc(C[m.nodeId].command)}</span>
                  <div class="font-mono-tech text-[9px] text-cyan-300/80">${esc(m.code)}</div>
                  <div class="font-mono-tech font-extrabold text-sm text-white mt-0.5">${esc(m.val)}</div>
                  <div class="text-[10px] text-emerald-200/80 truncate">${esc(m.title)}</div>
                </div>`).join('')}
            </div>
          </div>
        </article>`;
      }

      // S3: BINARY MAGNETIC DIPOLE INTERFERENCE FIELD
      if (skeleton === 'versus') {
        const v = extractVersusPoles(pack);
        return `<article class="ux-paradigm-root persona-aurora-card ${showXray ? 'show-xray' : ''}" data-host="${esc(groupIdx)}" style="--card-accent:#38BDF8;">
          <canvas data-persona-canvas="aurora-dipole" class="absolute inset-0 w-full h-full pointer-events-none z-0"></canvas>
          <div class="relative z-10 p-5 flex flex-col justify-between min-h-[360px]">
            <header class="flex items-center justify-between">
              <span class="font-mono-tech text-[10px] tracking-[0.2em] text-cyan-300">NORTH POLE // CYAN SINGULARITY</span>
              <span class="font-mono-tech text-[10px] tracking-[0.2em] text-emerald-300">SOUTH POLE // EMERALD SINGULARITY</span>
            </header>

            <div class="grid grid-cols-2 gap-5 my-auto">
              <div role="button" tabindex="0" data-mv-detail="${esc(v.poleA.nodeId)}" class="p-region aurora-glass-pod p-4 border-cyan-400/45">
                <span class="zone-xray-pill font-mono-tech">${esc(C[v.poleA.nodeId].command)}</span>
                <div class="font-mono-tech text-xs font-bold text-cyan-300">${esc(v.poleA.code)}</div>
                <div class="text-[11px] text-slate-300 truncate">${esc(v.poleA.name)}</div>
                <div class="font-mono-tech font-extrabold text-[26px] text-white aurora-glow-text mt-2">${esc(v.poleA.mainMetric)}</div>
                <div class="font-mono-tech text-xs text-cyan-300 mt-1">${esc(v.poleA.subMetric)}</div>
              </div>

              <div role="button" tabindex="0" data-mv-detail="${esc(v.poleB.nodeId)}" class="p-region aurora-glass-pod p-4 border-emerald-400/45 text-right">
                <span class="zone-xray-pill font-mono-tech">${esc(C[v.poleB.nodeId].command)}</span>
                <div class="font-mono-tech text-xs font-bold text-emerald-300">${esc(v.poleB.code)}</div>
                <div class="text-[11px] text-slate-300 truncate">${esc(v.poleB.name)}</div>
                <div class="font-mono-tech font-extrabold text-[26px] text-white aurora-glow-text mt-2">${esc(v.poleB.mainMetric)}</div>
                <div class="font-mono-tech text-xs text-emerald-300 mt-1">${esc(v.poleB.subMetric)}</div>
              </div>
            </div>

            <div class="aurora-glass-pod px-4 py-2.5">
              <div class="flex justify-between font-mono-tech text-[10px] text-slate-300 mb-1.5">
                <span class="text-cyan-300">${esc(v.poleA.subMetric)}</span>
                <span>MAGNETIC EQUILIBRIUM</span>
                <span class="text-emerald-300">${esc(v.poleB.subMetric)}</span>
              </div>
              <div class="h-2 rounded-full bg-slate-900 overflow-hidden flex">
                <div class="h-full bg-gradient-to-r from-cyan-400 to-sky-300" style="width:${v.ratioA}%"></div>
                <div class="h-full bg-gradient-to-l from-emerald-400 to-teal-300 flex-1"></div>
              </div>
            </div>
          </div>
        </article>`;
      }

      // S4: STAR-CHART CONSTELLATION DIRECTORY + DEEP-SEA REFRACTION LENS
      if (skeleton === 'workspace') {
        const primaryDetail = others.find(n=>componentRole(n)==='document') || others[0] || driver;
        const detailRow = fusionRow(primaryDetail);
        return `<article class="ux-paradigm-root persona-aurora-card ${showXray ? 'show-xray' : ''}" style="width:592px;" data-host="${esc(groupIdx)}">
          <canvas data-persona-canvas="aurora" class="absolute inset-0 w-full h-full pointer-events-none z-0 opacity-55"></canvas>
          <div class="relative z-10 p-5 grid grid-cols-12 gap-4 min-h-[364px]">
            <aside role="button" tabindex="0" data-mv-detail="${esc(driver.id)}" class="p-region col-span-5 aurora-glass-pod p-3.5 flex flex-col justify-between">
              <span class="zone-xray-pill font-mono-tech">${esc(C[driver.id].command)}</span>
              <div>
                <div class="font-mono-tech text-[10px] text-cyan-300 uppercase tracking-widest mb-2.5">✦ CONSTELLATION INDEX</div>
                <div class="space-y-2 relative pl-3 border-l border-cyan-400/30">
                  ${dRows.map((r, idx) => `
                    <button type="button" data-select="${esc(driver.id)}" data-index="${idx}"
                      class="w-full text-left p-2 rounded-xl transition cursor-pointer relative ${
                        driver.selected === idx ? 'bg-emerald-400/20 border border-emerald-300/60 text-white' : 'text-slate-300 hover:bg-white/5'
                      }">
                      <span class="absolute -left-[17px] top-3.5 w-2 h-2 rounded-full ${driver.selected === idx ? 'bg-emerald-300 shadow-[0_0_8px_#6EE7B7]' : 'bg-cyan-500/50'}"></span>
                      <div class="text-[11.5px] font-semibold line-clamp-2">${esc(primaryTitle(r))}</div>
                    </button>`).join('')}
                </div>
              </div>
              <div class="font-mono-tech text-[9.5px] text-emerald-300/70">DEEP-SEA LENS SYNCED</div>
            </aside>

            <div role="button" tabindex="0" data-mv-detail="${esc(primaryDetail.id)}" class="p-region col-span-7 aurora-glass-pod p-4 flex flex-col justify-between bg-slate-950/75">
              <span class="zone-xray-pill font-mono-tech">${esc(C[primaryDetail.id].command)}</span>
              <div>
                <div class="font-mono-tech text-[10px] text-emerald-300 mb-1">${esc(detailRow.id || detailRow.category || 'MONOGRAPH')}</div>
                <h4 class="font-display font-bold text-[16px] text-white leading-snug mb-2.5">${esc(primaryTitle(detailRow))}</h4>
                <p class="text-xs leading-relaxed text-slate-200/90 line-clamp-5 m-0 pl-3 border-l-2 border-emerald-400/60">
                  ${esc(fusionText(detailRow) || secondaryMeta(detailRow))}
                </p>
              </div>
              <div class="flex items-center justify-between pt-2 border-t border-white/10 font-mono-tech text-[10px] text-cyan-300">
                ${metricRows.slice(0, 2).map(m => `<span>${esc(m.code)}: <b class="text-white">${esc(m.val)}</b></span>`).join('')}
              </div>
            </div>
          </div>
        </article>`;
      }

      // S6: HOLOGRAPHIC ICE-CRYSTAL FROSTED SHEET STACK
      if (skeleton === 'stack') {
        const {tabNodes,activeNode,ar}=mediaSheet(pack,groupIdx);

        return `<article class="ux-paradigm-root persona-aurora-card ${showXray ? 'show-xray' : ''}" data-host="${esc(groupIdx)}">
          <canvas data-persona-canvas="aurora" class="absolute inset-0 w-full h-full pointer-events-none z-0"></canvas>
          <div class="mv-aurora-cover">${recordArt(pack)}</div><div class="relative z-10 p-5 flex flex-col justify-between min-h-[364px]">
            <div role="button" tabindex="0" data-mv-detail="${esc(driver.id)}" class="p-region flex items-center justify-between gap-3">
              <span class="zone-xray-pill font-mono-tech">${esc(C[driver.id].command)}</span>
              <div>
                <span class="font-mono-tech text-[9.5px] text-emerald-300 tracking-widest uppercase">AURORA HOLOGRAPHIC CURATION</span>
                <h3 class="font-display font-extrabold text-[22px] text-white aurora-glow-text mt-1">${esc(primaryTitle(dr))}</h3>
              </div>
              <span class="font-mono-tech font-extrabold text-sm px-3 py-1.5 rounded-2xl bg-emerald-400/20 border border-emerald-300/60 text-emerald-200">${esc(t.heroValue)}</span>
            </div>

            <div class="aurora-glass-pod p-4 mt-auto">
              <div class="flex items-center gap-1.5 pb-2.5 mb-2.5 border-b border-white/10 overflow-x-auto">
                ${tabNodes.map(tn => `
                  <button type="button" data-sheet-tab="${esc(groupIdx)}" data-node-id="${esc(tn.id)}" aria-pressed="${tn.id===activeNode.id}"
                    class="px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                      tn.id === activeNode.id ? 'bg-emerald-400/25 text-emerald-200 border border-emerald-300/60' : 'text-slate-300 hover:text-white'
                    }">${esc(C[tn.id].label)}</button>`).join('')}
              </div>
              <div role="button" tabindex="0" data-mv-detail="${esc(activeNode.id)}" class="p-region">
                <span class="zone-xray-pill font-mono-tech">${esc(C[activeNode.id].command)}</span>
                <div class="font-display font-bold text-sm text-white">${esc(primaryTitle(ar))}</div>
                <div class="font-mono-tech text-xs text-cyan-300 mt-1">${esc(secondaryMeta(ar))}</div>
              </div>
            </div>
          </div>
        </article>`;
      }

      // S1 & S5 Default: Lunar Singularity Orbital Core + Bioluminescent Glass Pod
      const nodeCount = pack.nodes.length;
      return `<article class="ux-paradigm-root persona-aurora-card ${showXray ? 'show-xray' : ''}" data-host="${esc(groupIdx)}" style="--card-accent:#34D399;">
        <canvas data-persona-canvas="aurora" class="absolute inset-0 w-full h-full pointer-events-none z-0"></canvas>
        <div class="relative z-10 p-5 grid grid-cols-12 gap-4 items-stretch min-h-[360px]">
          <div class="col-span-5 flex flex-col justify-between py-1">
            <div class="flex items-center gap-2">
              <span class="font-display font-extrabold text-[22px] text-cyan-300 aurora-glow-text leading-none">${skeleton === 'bento' ? 'S5' : 'S1'}</span>
              <div>
                <div class="font-display font-bold text-xs tracking-[0.14em] uppercase text-white">KUUVAHKI ORBIT</div>
                <div class="font-mono-tech text-[9.5px] text-emerald-300/80">月矩力 · 引力环绕座舱</div>
              </div>
            </div>
            <div class="space-y-1.5 my-auto pt-16">
              ${ux.tabs.map(tab => `
                <button type="button" data-select="${esc(ux.driverId)}" data-index="${tab.idx}" aria-pressed="${tab.idx===ux.driverSelected}"
                  class="w-full flex items-center justify-between px-3 py-1.5 rounded-full text-[11px] font-medium transition cursor-pointer backdrop-blur-md border ${
                    ux.driverSelected === tab.idx
                      ? 'bg-emerald-400/20 border-emerald-300/75 text-white shadow-[0_0_18px_rgba(52,211,153,0.35)]'
                      : 'bg-slate-900/45 border-white/10 text-slate-300 hover:border-cyan-300/40'
                  }">
                  <span class="font-mono-tech font-bold">${esc(tab.label)}</span>
                  <span class="font-mono-tech text-[10px] text-emerald-300">${esc(tab.sub || 'ORBIT')}</span>
                </button>`).join('')}
            </div>
            <div class="font-mono-tech text-[9.5px] text-cyan-200/60">● 移动光标感知月矩磁力线偏转</div>
          </div>

          <div class="col-span-7 aurora-glass-pod p-4 flex flex-col justify-between">
            <div role="button" tabindex="0" data-mv-detail="${esc(driver.id)}" class="p-region rounded-xl p-1">
              <span class="zone-xray-pill font-mono-tech">${esc(C[driver.id].command)}</span>
              <div class="flex items-center justify-between gap-2">
                <span class="font-mono-tech text-[10px] uppercase tracking-widest text-cyan-300/90">${esc(t.heroCode)} · GEOMAGNETIC</span>
                <span class="font-mono-tech text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-emerald-400/15 text-emerald-300 border border-emerald-400/30">${esc(t.heroDelta)}</span>
              </div>
              <div class="font-display font-extrabold text-[17px] text-white mt-1 truncate">${esc(ux.appTitle)}</div>
              <div class="font-mono-tech font-extrabold text-[26px] text-emerald-300 aurora-glow-text leading-tight mt-0.5">${esc(t.heroValue)}</div>
            </div>
            <div role="button" tabindex="0" data-mv-detail="${esc((chartNode || driver).id)}" class="p-region h-[76px] w-full my-1.5 relative rounded-xl overflow-hidden">
              <span class="zone-xray-pill font-mono-tech">${esc(C[(chartNode || driver).id].command)}</span>
              ${series.length>1?'<canvas data-persona-canvas="aurora-wave" data-values="'+encodedSeries+'" class="w-full h-full block"></canvas>':'<div class="mv-excerpt">'+esc(fusionText(dr)||ux.appTitle)+'</div>'}
            </div>
            <div class="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
              <div class="min-w-0 flex-1 space-y-1.5">
                ${metricRows.slice(0, 2).map(m => `
                  <div role="button" tabindex="0" data-mv-detail="${esc(m.nodeId)}" class="p-region flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] transition">
                    <span class="zone-xray-pill font-mono-tech">${esc(C[m.nodeId].command)}</span>
                    <span class="text-[11px] text-slate-200 truncate">${esc(m.title)}</span>
                    <span class="font-mono-tech text-[10.5px] font-bold text-cyan-300 flex-shrink-0">${esc(m.val)}</span>
                  </div>`).join('')}
              </div>
              <div class="w-14 h-14 flex-shrink-0 relative grid place-items-center font-mono-tech text-[10px] font-bold text-emerald-300 border border-emerald-400/35 rounded-full">
                ${nodeCount} CLI
              </div>
            </div>
          </div>
        </div>
      </article>`;
    }

    // =========================================================================
    // 04. PERSIAN SHIA GEMSTONE POLYMORPHIC RENDERER (Adapts across S1~S6!)
    // =========================================================================
    function renderPersianPolymorphic(skeleton, pack, groupIdx) {
      const t = extractUnifiedTelemetry(pack);
      const { ux, driver, dRows, others, dr, metricRows } = t;

      const cornerMedallionSVG = posCls => `
        <svg class="persian-corner-shamsa ${posCls}" viewBox="0 0 60 60" aria-hidden="true">
          <g transform="translate(30,30)">
            <polygon points="0,-28 7,-12 20,-20 12,-7 28,0 12,7 20,20 7,12 0,28 -7,12 -20,20 -12,7 -28,0 -12,-7 -20,-20 -7,-12" fill="#0D9488" stroke="#FBBF24" stroke-width="2"/>
            <polygon points="0,-18 5,-5 18,0 5,5 0,18 -5,5 -18,0 -5,-5" fill="#047857" stroke="#FDE68A" stroke-width="1.5"/>
            <circle r="5" fill="#F59E0B" stroke="#FFFBEB" stroke-width="1"/>
          </g>
        </svg>`;

      // S2: CHAHAR BAGH TURQUOISE CANAL & BRASS ASTROLABE (Persian Royal Garden Route!)
      if (skeleton === 'timeline') {
        const fromSt = dr.from || t.heroCode || 'ORIGIN PAVILION';
        const toSt = dr.to || 'DEST PAVILION';
        return `<div class="persona-persian-stage-pad">
          <article class="ux-paradigm-root persona-persian-card ${showXray ? 'show-xray' : ''}" data-host="${esc(groupIdx)}">
            ${cornerMedallionSVG('-top-5 -left-5')}${cornerMedallionSVG('-top-5 -right-5')}
            ${cornerMedallionSVG('-bottom-5 -left-5')}${cornerMedallionSVG('-bottom-5 -right-5')}
            <canvas data-persona-canvas="persian-canal" class="absolute inset-0 w-full h-full rounded-[12px] pointer-events-none z-0"></canvas>

            <div class="relative z-10 p-5 flex flex-col justify-between min-h-[368px]">
              <header class="flex items-center justify-between bg-slate-950/85 border border-amber-400/70 rounded-lg px-3.5 py-2">
                <span class="font-persian font-bold text-xs tracking-wider text-amber-200">❖ CHAHAR BAGH ASTROLABE &amp; WATERWAY</span>
                <div class="flex gap-1">
                  ${ux.tabs.map(tab => `
                    <button type="button" data-select="${esc(ux.driverId)}" data-index="${tab.idx}" aria-pressed="${tab.idx===ux.driverSelected}"
                      class="persian-gem-tab ${ux.driverSelected === tab.idx ? 'active' : ''}">${esc(tab.label)}</button>`).join('')}
                </div>
              </header>

              <!-- Origin Pavilion -> Gilded Turquoise Canal -> Destination Pavilion -->
              <div role="button" tabindex="0" data-mv-detail="${esc(driver.id)}"
                class="p-region my-3 bg-slate-950/80 border-2 border-amber-400/80 rounded-xl p-4 flex items-center justify-between gap-3">
                <span class="zone-xray-pill font-mono-tech">${esc(C[driver.id].command)}</span>
                <div>
                  <div class="font-persian text-[10px] text-teal-300">ORIGIN PAVILION</div>
                  <div class="font-display font-bold text-base text-amber-100">${esc(fromSt)}</div>
                  <div class="font-mono-tech font-extrabold text-[22px] text-amber-300">${esc(dr.departure || '—')}</div>
                </div>
                <div class="flex-1 flex flex-col items-center px-2">
                  <span class="font-mono-tech text-[10px] px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-300 text-amber-200">
                    ۞ ${esc(dr.code || '—')} · ${esc(dr.duration || '—')}
                  </span>
                  <div class="w-full h-2.5 rounded-full bg-gradient-to-r from-teal-500 via-emerald-300 to-teal-500 border border-amber-300 my-2"></div>
                  <span class="font-mono-tech text-[9.5px] text-emerald-300">${esc(dr.seats || t.heroDelta)}</span>
                </div>
                <div class="text-right">
                  <div class="font-persian text-[10px] text-emerald-300">SANCTUARY ARRIVAL</div>
                  <div class="font-display font-bold text-base text-amber-100">${esc(toSt)}</div>
                  <div class="font-mono-tech font-extrabold text-[22px] text-emerald-300">${esc(dr.arrival || '—')}</div>
                </div>
              </div>

              <div class="grid grid-cols-3 gap-2.5">
                ${metricRows.slice(0, 3).map(m => `
                  <div role="button" tabindex="0" data-mv-detail="${esc(m.nodeId)}"
                    class="p-region bg-slate-950/85 border border-amber-400/55 rounded-lg p-2.5 text-center">
                    <span class="zone-xray-pill font-mono-tech">${esc(C[m.nodeId].command)}</span>
                    <div class="font-persian text-[9.5px] text-amber-300">${esc(m.code)}</div>
                    <div class="font-mono-tech font-extrabold text-sm text-white mt-0.5">${esc(m.val)}</div>
                    <div class="text-[10px] text-teal-200/85 truncate">${esc(m.title)}</div>
                  </div>`).join('')}
              </div>
            </div>
          </article>
        </div>`;
      }

      // S3: TWIN MINARET MIRRORED POINTED ARCHES (Lapis Left Arch vs Emerald Right Arch + Ruby Scale!)
      if (skeleton === 'versus') {
        const v = extractVersusPoles(pack);
        return `<div class="persona-persian-stage-pad">
          <article class="ux-paradigm-root persona-persian-card ${showXray ? 'show-xray' : ''}" data-host="${esc(groupIdx)}">
            ${cornerMedallionSVG('-top-5 -left-5')}${cornerMedallionSVG('-top-5 -right-5')}
            <canvas data-persona-canvas="persian" class="absolute inset-0 w-full h-full rounded-[12px] pointer-events-none z-0 opacity-35"></canvas>
            <div class="relative z-10 p-5 flex flex-col justify-between min-h-[364px]">
              <div class="text-center font-persian font-bold text-xs tracking-[0.22em] text-amber-200 bg-slate-950/85 border border-amber-400/60 py-1.5 rounded-lg">
                ❖ TWIN IWAN SYMMETRY // LAPIS VS MALACHITE ❖
              </div>

              <div class="grid grid-cols-2 gap-4 my-3 relative">
                <!-- Central Ruby Diamond Scale -->
                <div class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-10 h-10 rotate-45 bg-rose-700 border-2 border-amber-300 grid place-items-center shadow-lg">
                  <span class="-rotate-45 font-persian font-bold text-[10px] text-amber-100">VS</span>
                </div>

                <div role="button" tabindex="0" data-mv-detail="${esc(v.poleA.nodeId)}"
                  class="p-region rounded-t-[48px] rounded-b-lg bg-[#0A1D4D]/92 border-2 border-amber-400 p-4 pt-7 text-center">
                  <span class="zone-xray-pill font-mono-tech">${esc(C[v.poleA.nodeId].command)}</span>
                  <div class="font-persian font-bold text-lg text-amber-300">${esc(v.poleA.code)}</div>
                  <div class="text-[11px] text-sky-200 truncate">${esc(v.poleA.name)}</div>
                  <div class="font-mono-tech font-extrabold text-[23px] text-white mt-2">${esc(v.poleA.mainMetric)}</div>
                  <div class="font-mono-tech text-xs text-emerald-300 mt-1">${esc(v.poleA.subMetric)}</div>
                </div>

                <div role="button" tabindex="0" data-mv-detail="${esc(v.poleB.nodeId)}"
                  class="p-region rounded-t-[48px] rounded-b-lg bg-[#06372E]/92 border-2 border-amber-400 p-4 pt-7 text-center">
                  <span class="zone-xray-pill font-mono-tech">${esc(C[v.poleB.nodeId].command)}</span>
                  <div class="font-persian font-bold text-lg text-amber-300">${esc(v.poleB.code)}</div>
                  <div class="text-[11px] text-teal-200 truncate">${esc(v.poleB.name)}</div>
                  <div class="font-mono-tech font-extrabold text-[23px] text-white mt-2">${esc(v.poleB.mainMetric)}</div>
                  <div class="font-mono-tech text-xs text-amber-200 mt-1">${esc(v.poleB.subMetric)}</div>
                </div>
              </div>

              <div class="bg-slate-950/85 border border-amber-400/60 rounded-lg p-2.5">
                <div class="h-2.5 rounded-full bg-slate-900 border border-amber-400/40 overflow-hidden flex">
                  <div class="h-full bg-gradient-to-r from-blue-600 to-cyan-400" style="width:${v.ratioA}%"></div>
                  <div class="h-full bg-gradient-to-l from-emerald-600 to-teal-300 flex-1"></div>
                </div>
              </div>
            </div>
          </article>
        </div>`;
      }

      // S4: SHAHNAMEH ILLUMINATED PARCHMENT FOLIO (Warm Parchment Right Leaf for Deep Reading!)
      if (skeleton === 'workspace') {
        const primaryDetail = others.find(n=>componentRole(n)==='document') || others[0] || driver;
        const detailRow = fusionRow(primaryDetail);
        return `<div class="persona-persian-stage-pad">
          <article class="ux-paradigm-root persona-persian-card ${showXray ? 'show-xray' : ''}" style="width:596px;" data-host="${esc(groupIdx)}">
            ${cornerMedallionSVG('-top-5 -left-5')}${cornerMedallionSVG('-top-5 -right-5')}
            <div class="relative z-10 p-4 grid grid-cols-12 gap-3.5 min-h-[364px]">
              <!-- Left Lapis & Gold Leaf Index -->
              <aside role="button" tabindex="0" data-mv-detail="${esc(driver.id)}"
                class="p-region col-span-5 bg-slate-950/90 border border-amber-400/70 rounded-lg p-3 flex flex-col justify-between">
                <span class="zone-xray-pill font-mono-tech">${esc(C[driver.id].command)}</span>
                <div>
                  <div class="font-persian text-[11px] text-amber-300 border-b border-amber-400/35 pb-1.5 mb-2">❖ SHAHNAMEH FOLIO INDEX</div>
                  <div class="space-y-1.5">
                    ${dRows.map((r, idx) => `
                      <button type="button" data-select="${esc(driver.id)}" data-index="${idx}"
                        class="w-full text-left p-2 rounded border transition cursor-pointer ${
                          driver.selected === idx ? 'bg-amber-500/20 border-amber-300 text-amber-100' : 'border-transparent text-slate-300 hover:bg-white/5'
                        }">
                        <div class="text-[11px] font-semibold line-clamp-2">${esc(primaryTitle(r))}</div>
                      </button>`).join('')}
                  </div>
                </div>
                <div class="font-mono-tech text-[9.5px] text-teal-300">ILLUMINATED MANUSCRIPT</div>
              </aside>

              <!-- Right Warm Parchment Folio Leaf -->
              <div role="button" tabindex="0" data-mv-detail="${esc(primaryDetail.id)}"
                class="p-region col-span-7 persian-parchment rounded-lg p-4 flex flex-col justify-between">
                <span class="zone-xray-pill font-mono-tech">${esc(C[primaryDetail.id].command)}</span>
                <div>
                  <div class="flex items-center justify-between font-mono-tech text-[10px] text-amber-800 border-b border-amber-700/25 pb-1 mb-2">
                    <span>ROYAL SCRIPTORIUM</span>
                    <span>${esc(detailRow.id || detailRow.category || 'FOLIO I')}</span>
                  </div>
                  <h4 class="font-editorial font-bold text-[16px] text-slate-900 leading-snug mb-2">${esc(primaryTitle(detailRow))}</h4>
                  <p class="font-editorial text-[12px] leading-relaxed text-slate-800 line-clamp-4 m-0">
                    ${esc(fusionText(detailRow) || secondaryMeta(detailRow))}
                  </p>
                </div>
                <div class="flex items-center justify-between pt-2 border-t border-amber-700/20 font-mono-tech text-[10px] text-teal-900 font-bold">
                  ${metricRows.slice(0, 2).map(m => `<span>❖ ${esc(m.code)}: ${esc(m.val)}</span>`).join('')}
                </div>
              </div>
            </div>
          </article>
        </div>`;
      }

      // S6: QAJAR OROSI STAINED-GLASS LATTICE WINDOW
      if (skeleton === 'stack') {
        const {tabNodes,activeNode,ar}=mediaSheet(pack,groupIdx);

        return `<div class="persona-persian-stage-pad">
          <article class="ux-paradigm-root persona-persian-card ${showXray ? 'show-xray' : ''}" data-host="${esc(groupIdx)}">
            ${cornerMedallionSVG('-top-5 -left-5')}${cornerMedallionSVG('-top-5 -right-5')}
            <div class="relative z-10 p-5 flex flex-col justify-between min-h-[364px]">
              <div role="button" tabindex="0" data-mv-detail="${esc(driver.id)}"
                class="p-region h-40 rounded-t-[36px] border-2 border-amber-400 relative overflow-hidden flex items-end p-4">
                <span class="zone-xray-pill font-mono-tech">${esc(C[driver.id].command)}</span>
                <div class="absolute inset-0">${recordArt(pack)}</div>
                <div class="absolute inset-0 persian-orosi-lattice bg-slate-950/35"></div>
                <div class="relative z-10 flex items-end justify-between w-full">
                  <div>
                    <span class="font-persian text-[10px] text-amber-300">OROSI STAINED-GLASS PAVILION</span>
                    <h3 class="font-display font-extrabold text-[19px] text-white">${esc(primaryTitle(dr))}</h3>
                  </div>
                  <span class="persian-gem-tab active">${esc(t.heroValue)}</span>
                </div>
              </div>

              <div class="bg-slate-950/90 border border-amber-400/70 rounded-xl p-3.5 mt-3">
                <div class="flex items-center gap-1.5 pb-2 mb-2 border-b border-amber-400/25 overflow-x-auto">
                  ${tabNodes.map(tn => `
                    <button type="button" data-sheet-tab="${esc(groupIdx)}" data-node-id="${esc(tn.id)}" aria-pressed="${tn.id===activeNode.id}"
                      class="persian-gem-tab ${tn.id === activeNode.id ? 'active' : ''}">${esc(C[tn.id].label)}</button>`).join('')}
                </div>
                <div role="button" tabindex="0" data-mv-detail="${esc(activeNode.id)}" class="p-region">
                  <span class="zone-xray-pill font-mono-tech">${esc(C[activeNode.id].command)}</span>
                  <div class="font-bold text-sm text-amber-100">${esc(primaryTitle(ar))}</div>
                  <div class="font-mono-tech text-xs text-teal-300 mt-1">${esc(secondaryMeta(ar))}</div>
                </div>
              </div>
            </div>
          </article>
        </div>`;
      }

      // S1 & S5 Default: Girih Mandala Courtyard + Pointed Mihrab Arch Ledger
      const allInscribedRows = [
        { nodeId: driver.id, code: t.heroCode, val: t.heroValue, delta: t.heroDelta, pos: t.isPositive },
        ...metricRows.slice(0, 4)
      ];
      return `<div class="persona-persian-stage-pad">
        <article class="ux-paradigm-root persona-persian-card ${showXray ? 'show-xray' : ''}" data-host="${esc(groupIdx)}" style="--card-accent:#F59E0B;">
          ${cornerMedallionSVG('-top-5 -left-5')}${cornerMedallionSVG('-top-5 -right-5')}
          ${cornerMedallionSVG('-bottom-5 -left-5')}${cornerMedallionSVG('-bottom-5 -right-5')}
          <canvas data-persona-canvas="persian" class="absolute inset-0 w-full h-full rounded-[12px] pointer-events-none z-0"></canvas>
          <div class="relative z-10 p-5 flex flex-col justify-between min-h-[368px]">
            <header class="flex items-center justify-between gap-2 bg-slate-950/80 border border-amber-400/70 rounded-lg px-3.5 py-2 backdrop-blur-xs">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="font-persian font-extrabold text-[18px] text-amber-300 leading-none">${skeleton === 'bento' ? 'S5' : 'S1'}</span>
                <div class="min-w-0">
                  <div class="font-persian font-bold text-[12px] tracking-wider text-amber-200 truncate">ESFAHAN GEMSTONE LABYRINTH</div>
                  <div class="font-mono-tech text-[9.5px] text-teal-300/90 truncate">${esc(ux.appTitle)}</div>
                </div>
              </div>
              <div class="flex items-center gap-1 flex-shrink-0">
                ${ux.tabs.map(tab => `
                  <button type="button" data-select="${esc(ux.driverId)}" data-index="${tab.idx}" aria-pressed="${tab.idx===ux.driverSelected}"
                    class="persian-gem-tab ${ux.driverSelected === tab.idx ? 'active' : ''}">${esc(tab.label)}</button>`).join('')}
              </div>
            </header>

            <div class="grid grid-cols-12 gap-3 items-stretch mt-3 flex-1">
              <div role="button" tabindex="0" data-mv-detail="${esc(driver.id)}" class="p-region col-span-5 rounded-xl border border-amber-400/40 bg-slate-950/15 flex flex-col justify-end p-3">
                <span class="zone-xray-pill font-mono-tech">${esc(C[driver.id].command)}</span>
                <div class="bg-slate-950/82 border border-amber-400/60 rounded-lg p-2.5 backdrop-blur-xs">
                  <div class="font-mono-tech text-[9px] text-teal-300 uppercase tracking-widest">ROYAL SANCTUARY</div>
                  <div class="font-mono-tech font-extrabold text-[20px] text-amber-200 mt-0.5">${esc(t.heroValue)}</div>
                  <div class="font-mono-tech text-[10.5px] font-bold text-emerald-300">${esc(t.heroCode)} · ${esc(t.heroDelta)}</div>
                </div>
              </div>
              <div class="col-span-7 relative flex flex-col justify-center">
                <svg class="absolute inset-0 w-full h-full pointer-events-none z-0" viewBox="0 0 300 260" preserveAspectRatio="none" aria-hidden="true">
                  <rect x="2" y="2" width="296" height="256" rx="10" fill="rgba(8, 20, 48, 0.90)" stroke="#F59E0B" stroke-width="2.5"/>
                  <path d="M 18 248 L 18 98 C 18 46, 95 26, 150 12 C 205 26, 282 46, 282 98 L 282 248 Z" fill="rgba(6, 15, 38, 0.94)" stroke="#FBBF24" stroke-width="2.5"/>
                </svg>
                <div class="relative z-10 pt-10 pb-4 px-6 space-y-1.5">
                  <div class="text-center font-persian text-[10px] tracking-[0.22em] text-amber-300/90 uppercase mb-2">❖ INSCRIBED CLI LEDGER ❖</div>
                  ${allInscribedRows.map(row => `
                    <div role="button" tabindex="0" data-mv-detail="${esc(row.nodeId)}" class="p-region flex items-center justify-between gap-2 py-1 px-2 rounded border-b border-amber-400/20 hover:bg-amber-400/10 transition">
                      <span class="zone-xray-pill font-mono-tech">${esc(C[row.nodeId].command)}</span>
                      <span class="font-mono-tech text-[10.5px] font-bold text-amber-200 w-14 truncate">${esc(row.code)}</span>
                      <span class="font-mono-tech text-[11px] font-extrabold text-white text-right flex-1 truncate">${esc(row.val)}</span>
                      <span class="font-mono-tech text-[10px] font-bold ${row.pos ? 'text-emerald-300' : 'text-rose-400'} w-16 text-right truncate">${esc(row.delta)}</span>
                    </div>`).join('')}
                </div>
              </div>
            </div>
          </div>
        </article>
      </div>`;
    }


const layouts={hero:'hero',route:'timeline',versus:'versus',reader:'workspace',board:'bento',media:'stack'};
const renderers={vaporwave:renderVaporwavePolymorphic,persona:renderPersona5Polymorphic,aurora:renderAuroraPolymorphic,persian:renderPersianPolymorphic};
return {sheet:(group,id)=>{activeSheetTabs[group]=id},mediaSheet,face(theme,m,wide){
  const group=m.nodes.map(n=>n.id).join('|');
  const markup=renderers[theme](layouts[m.kind],m,group);
  const media=m.nodes.find(n=>componentRole(n)==='media');
  const choices=m.kind==='media'&&fusionRows(m.driver).length>1?
    '<nav class="mv-records" aria-label="选择媒体记录">'+fusionList(m.driver,fusionRows(m.driver).length)+'</nav>':'';
  const chips=m.nodes.map(n=>fusionBtn(n)).join('');
  const unavailable=m.nodes.filter(n=>status[n.id]!=='ready').map(n=>'<div>'+esc(C[n.id].label)+stateComponent(n)+'</div>').join('');
  return '<div class="mv-surface" data-persona="'+theme+'" data-skeleton="'+layouts[m.kind]+'"><div class="mv-design">'+markup+'</div></div>'+
    choices+m.nodes.map(n=>fxCalculator(n,fusionRow(n))).join('')+'<div class="mv-sources">'+chips+'</div>'+unavailable+(wide&&media?playableAsset(fusionRow(media)):'')+sourceBar(m);
}};
})();
