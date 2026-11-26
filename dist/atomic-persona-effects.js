'use strict';
const personaEffects=(()=>{
const pointer={active:false,x:0,y:0};
const $$=selector=>Array.from(document.querySelectorAll('.mv-surface '+selector)).filter(c=>{
  const r=c.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;
});
document.addEventListener('pointermove',e=>{const rect=$('#boards').getBoundingClientRect();pointer.active=!!e.target.closest('.mv-surface');pointer.x=e.clientX-rect.left;pointer.y=e.clientY-rect.top},{passive:true});
    function renderActivePersonaCanvases(now) {
      // 01-S2. WANGAN MIDNIGHT HIGHWAY PERSPECTIVE SHADER
      $$('canvas[data-persona-canvas="vapor-highway"]').forEach(cvs => {
        const rect = cvs.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dpr = Math.min(2,window.devicePixelRatio || 1);
        if (cvs.width !== Math.round(rect.width * dpr) || cvs.height !== Math.round(rect.height * dpr)) {
          cvs.width = Math.round(rect.width * dpr); cvs.height = Math.round(rect.height * dpr);
        }
        const ctx = cvs.getContext('2d');
        ctx.clearRect(0,0,cvs.width,cvs.height);
        ctx.save(); ctx.scale(dpr, dpr);
        const w = rect.width, h = rect.height, hy = h * 0.42;
        const sky = ctx.createLinearGradient(0, 0, 0, hy);
        sky.addColorStop(0, '#090119'); sky.addColorStop(1, '#FF2A85');
        ctx.fillStyle = sky; ctx.fillRect(0, 0, w, hy);

        // Sunset orb at highway vanishing point
        ctx.beginPath(); ctx.arc(w / 2, hy, 44, Math.PI, 0);
        ctx.fillStyle = '#FFF07C'; ctx.fill();

        ctx.fillStyle = '#120428'; ctx.fillRect(0, hy, w, h - hy);
        // 3-Lane Neon Highway rushing forward
        ctx.beginPath();
        ctx.moveTo(w * 0.44, hy); ctx.lineTo(w * 0.04, h);
        ctx.lineTo(w * 0.96, h); ctx.lineTo(w * 0.56, hy);
        ctx.closePath();
        ctx.fillStyle = 'rgba(22, 10, 52, 0.95)'; ctx.fill();
        ctx.strokeStyle = '#01CDFE'; ctx.lineWidth = 2.5; ctx.stroke();

        // Animated dashed center lane dividers
        const phase = (now * 0.0028) % 1;
        for (let i = 0; i < 7; i++) {
          const t1 = (i + phase) / 7;
          const t2 = Math.min(1, t1 + 0.07);
          const y1 = hy + Math.pow(t1, 2.1) * (h - hy);
          const y2 = hy + Math.pow(t2, 2.1) * (h - hy);
          ctx.strokeStyle = '#FF71CE'; ctx.lineWidth = 1.5 + t1 * 3;
          ctx.beginPath(); ctx.moveTo(w / 2, y1); ctx.lineTo(w / 2, y2); ctx.stroke();
        }
        ctx.restore();
      });

      // 03-S2. POLAR GEODESIC TRAJECTORY SHADER
      $$('canvas[data-persona-canvas="aurora-geodesic"]').forEach(cvs => {
        const rect = cvs.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dpr = Math.min(2,window.devicePixelRatio || 1);
        if (cvs.width !== Math.round(rect.width * dpr) || cvs.height !== Math.round(rect.height * dpr)) {
          cvs.width = Math.round(rect.width * dpr); cvs.height = Math.round(rect.height * dpr);
        }
        const ctx = cvs.getContext('2d');
        ctx.clearRect(0,0,cvs.width,cvs.height);
        ctx.save(); ctx.scale(dpr, dpr);
        const w = rect.width, h = rect.height;

        // Curved Earth Limb Horizon
        ctx.beginPath();
        ctx.arc(w / 2, h * 1.65, h * 1.15, Math.PI * 1.18, Math.PI * 1.82);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)'; ctx.lineWidth = 2; ctx.stroke();

        // Glowing Geodesic Flight/Rail Arc
        const sx = w * 0.16, sy = h * 0.56, tx = w * 0.84, ty = h * 0.56, cy = h * 0.14;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(w / 2, cy, tx, ty);
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)'; ctx.lineWidth = 2.5; ctx.stroke();

        // Traveling Bioluminescent Packets along Geodesic Arc
        for (let k = 0; k < 4; k++) {
          const t = ((now * 0.00055) + k * 0.25) % 1;
          const inv = 1 - t;
          const px = inv * inv * sx + 2 * inv * t * (w / 2) + t * t * tx;
          const py = inv * inv * sy + 2 * inv * t * cy + t * t * ty;
          ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = '#A7F3D0'; ctx.fill();
        }
        ctx.restore();
      });

      // 03-S3. BINARY MAGNETIC DIPOLE INTERFERENCE SHADER
      $$('canvas[data-persona-canvas="aurora-dipole"]').forEach(cvs => {
        const rect = cvs.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dpr = Math.min(2,window.devicePixelRatio || 1);
        if (cvs.width !== Math.round(rect.width * dpr) || cvs.height !== Math.round(rect.height * dpr)) {
          cvs.width = Math.round(rect.width * dpr); cvs.height = Math.round(rect.height * dpr);
        }
        const ctx = cvs.getContext('2d');
        ctx.clearRect(0,0,cvs.width,cvs.height);
        ctx.save(); ctx.scale(dpr, dpr);
        const w = rect.width, h = rect.height;
        [
          { x: w * 0.24, y: h * 0.46, col: '56, 189, 248' },
          { x: w * 0.76, y: h * 0.46, col: '52, 211, 153' }
        ].forEach((pole, idx) => {
          for (let r = 1; r <= 4; r++) {
            const rad = 24 + r * 24 + Math.sin(now * 0.002 + idx * 2 + r) * 4;
            ctx.beginPath(); ctx.arc(pole.x, pole.y, rad, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(${pole.col}, ${0.38 - r * 0.07})`;
            ctx.lineWidth = 1.4; ctx.stroke();
          }
        });
        ctx.restore();
      });

      // 04-S2. PERSIAN CHAHAR BAGH WATERWAY & BRASS ASTROLABE SHADER
      $$('canvas[data-persona-canvas="persian-canal"]').forEach(cvs => {
        const rect = cvs.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dpr = Math.min(2,window.devicePixelRatio || 1);
        if (cvs.width !== Math.round(rect.width * dpr) || cvs.height !== Math.round(rect.height * dpr)) {
          cvs.width = Math.round(rect.width * dpr); cvs.height = Math.round(rect.height * dpr);
        }
        const ctx = cvs.getContext('2d');
        ctx.clearRect(0,0,cvs.width,cvs.height);
        ctx.save(); ctx.scale(dpr, dpr);
        const w = rect.width, h = rect.height;
        ctx.translate(w / 2, h / 2);
        ctx.rotate(now * 0.00025);
        for (let r = 56; r <= 156; r += 34) {
          ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.25)';
          ctx.setLineDash([6, 4]); ctx.lineWidth = 1.4; ctx.stroke();
        }
        ctx.restore();
      });

      // 01. VAPORWAVE FULL-CARD SHADER (Outrun Perspective Grid + Sliced Sun + Cyber Palms)
      $$('canvas[data-persona-canvas="vaporwave"]').forEach(cvs => {
        const rect = cvs.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dpr = Math.min(2,window.devicePixelRatio || 1);
        if (cvs.width !== Math.round(rect.width * dpr) || cvs.height !== Math.round(rect.height * dpr)) {
          cvs.width = Math.round(rect.width * dpr);
          cvs.height = Math.round(rect.height * dpr);
        }
        const ctx = cvs.getContext('2d');
        ctx.clearRect(0,0,cvs.width,cvs.height);
        ctx.save();
        ctx.scale(dpr, dpr);
        const w = rect.width, h = rect.height;
        const horizonY = h * 0.54;

        // Sky gradient
        const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
        sky.addColorStop(0, '#0D0221');
        sky.addColorStop(0.55, '#261447');
        sky.addColorStop(1, '#FF2A85');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, horizonY);

        // Twinkling synth stars
        for (let i = 0; i < 24; i++) {
          const sx = (i * 73) % w;
          const sy = (i * 37) % (horizonY * 0.72);
          const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(now * 0.004 + i));
          ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
          ctx.fillRect(sx, sy, 1.8, 1.8);
        }

        // Iconic Outrun Sliced Retro Sun
        const sunX = w * 0.44, sunY = horizonY - 18, sunR = 56;
        const sunGrad = ctx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR);
        sunGrad.addColorStop(0, '#FFF98C');
        sunGrad.addColorStop(0.5, '#FF71CE');
        sunGrad.addColorStop(1, '#B967FF');
        ctx.save();
        ctx.beginPath();
        ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = sunGrad;
        ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);
        // Animated horizontal sun slice cutouts
        ctx.fillStyle = '#240E44';
        for (let s = 0; s < 6; s++) {
          const sliceY = sunY + 4 + ((s * 9 + (now * 0.015) % 9));
          const sliceH = 1.5 + s * 0.9;
          ctx.fillRect(sunX - sunR, sliceY, sunR * 2, sliceH);
        }
        ctx.restore();

        // Lower Ground Dark Mirror
        const ground = ctx.createLinearGradient(0, horizonY, 0, h);
        ground.addColorStop(0, '#1E0836');
        ground.addColorStop(1, '#090216');
        ctx.fillStyle = ground;
        ctx.fillRect(0, horizonY, w, h - horizonY);

        // Scrolling 3D Perspective Laser Grid
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, horizonY, w, h - horizonY);
        ctx.clip();
        ctx.strokeStyle = 'rgba(1, 205, 254, 0.48)';
        ctx.lineWidth = 1.15;

        const vpX = sunX;
        for (let i = -12; i <= 12; i++) {
          ctx.beginPath();
          ctx.moveTo(vpX + i * 10, horizonY);
          ctx.lineTo(vpX + i * 85, h);
          ctx.stroke();
        }
        const scrollPhase = (now * 0.0009) % 1;
        for (let j = 0; j < 10; j++) {
          const t = (j + scrollPhase) / 10;
          const py = horizonY + Math.pow(t, 2.2) * (h - horizonY);
          ctx.strokeStyle = `rgba(255, 113, 206, ${0.18 + t * 0.55})`;
          ctx.beginPath();
          ctx.moveTo(0, py);
          ctx.lineTo(w, py);
          ctx.stroke();
        }
        ctx.restore();

        // Horizon Neon Glow Line
        ctx.strokeStyle = '#01CDFE';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, horizonY);
        ctx.lineTo(w, horizonY);
        ctx.stroke();

        // Swaying Neon Palm Fronds Silhouette on Left
        const sway = Math.sin(now * 0.002) * 4;
        ctx.strokeStyle = '#FF2A85';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(18, h);
        ctx.quadraticCurveTo(28, horizonY + 10, 42 + sway, horizonY - 52);
        ctx.stroke();
        for (let f = 0; f < 5; f++) {
          const ang = -2.4 + f * 0.65;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(42 + sway, horizonY - 52);
          ctx.quadraticCurveTo(
            42 + sway + Math.cos(ang) * 26,
            horizonY - 62 + Math.sin(ang) * 14,
            42 + sway + Math.cos(ang) * 48,
            horizonY - 38 + Math.sin(ang) * 24
          );
          ctx.stroke();
        }
        ctx.restore();
      });

      // 01B. VAPORWAVE HUD SPARKLINE + AUDIO SPECTRUM CANVAS
      $$('canvas[data-persona-canvas="vapor-hud"]').forEach(cvs => {
        const rect = cvs.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dpr = Math.min(2,window.devicePixelRatio || 1);
        if (cvs.width !== Math.round(rect.width * dpr) || cvs.height !== Math.round(rect.height * dpr)) {
          cvs.width = Math.round(rect.width * dpr);
          cvs.height = Math.round(rect.height * dpr);
        }
        const ctx = cvs.getContext('2d');
        ctx.clearRect(0,0,cvs.width,cvs.height);
        ctx.save();
        ctx.scale(dpr, dpr);
        const w = rect.width, h = rect.height;
        const topH = h * 0.56;

        // Subtle cyan matrix grid
        ctx.strokeStyle = 'rgba(1, 205, 254, 0.14)';
        ctx.lineWidth = 0.8;
        for (let gx = 0; gx < w; gx += 18) {
          ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, topH); ctx.stroke();
        }
        for (let gy = 0; gy <= topH; gy += 14) {
          ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
        }

        let vals = [];
        try { vals = JSON.parse(cvs.dataset.values); } catch (e) {}
        if(vals.length<2){ctx.restore();return}
        const min = Math.min(...vals), max = Math.max(...vals);
        const pts = vals.map((v, i) => ({
          x: 4 + (i / Math.max(1, vals.length - 1)) * (w - 8),
          y: topH - 6 - ((v - min) / (max - min || 1)) * (topH - 12)
        }));

        // Chromatic Magenta Shadow Curve + Glowing Cyan Curve
        ['#FF2A85', '#01CDFE'].forEach((col, pass) => {
          ctx.beginPath();
          pts.forEach((p, idx) => {
            const ox = pass === 0 ? -1.5 : 0;
            const oy = pass === 0 ? 1.8 : 0;
            if (idx === 0) ctx.moveTo(p.x + ox, p.y + oy);
            else ctx.lineTo(p.x + ox, p.y + oy);
          });
          ctx.strokeStyle = col;
          ctx.lineWidth = pass === 0 ? 2.6 : 2.2;
          ctx.stroke();
        });

        // Mirrored Synth Sound & Beat Spectrum at Bottom
        const eqY = h * 0.80;
        const bars = 26;
        const step = (w - 8) / bars;
        for (let i = 0; i < bars; i++) {
          const env = Math.sin((i / bars) * Math.PI);
          const amp = env * (3 + 11 * (0.5 + 0.5 * Math.sin(now * 0.011 + i * 0.7)));
          const bx = 4 + i * step;
          const g = ctx.createLinearGradient(0, eqY - amp, 0, eqY + amp);
          g.addColorStop(0, '#01CDFE');
          g.addColorStop(0.5, '#FFFFFF');
          g.addColorStop(1, '#FF71CE');
          ctx.fillStyle = g;
          ctx.fillRect(bx, eqY - amp, step - 2, amp * 2);
        }
        ctx.restore();
      });

      // 02. PERSONA 5 HALFTONE & DYNAMIC ACTION LINES SHADER
      $$('canvas[data-persona-canvas="persona"]').forEach(cvs => {
        const rect = cvs.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dpr = Math.min(2,window.devicePixelRatio || 1);
        if (cvs.width !== Math.round(rect.width * dpr) || cvs.height !== Math.round(rect.height * dpr)) {
          cvs.width = Math.round(rect.width * dpr);
          cvs.height = Math.round(rect.height * dpr);
        }
        const ctx = cvs.getContext('2d');
        ctx.clearRect(0,0,cvs.width,cvs.height);
        ctx.save();
        ctx.scale(dpr, dpr);
        const w = rect.width, h = rect.height;

        // Ben-Day Halftone Dots Pattern on Left Corner
        ctx.fillStyle = 'rgba(9, 9, 11, 0.28)';
        for (let x = 8; x < w * 0.55; x += 11) {
          for (let y = 8; y < h; y += 11) {
            const dist = Math.hypot(x, h - y);
            const r = Math.max(0.8, Math.min(3.4, (240 - dist) * 0.016));
            if (r > 0.9) {
              ctx.beginPath();
              ctx.arc(x, y, r, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        // Animated Punk Action Speed Wedges radiating from right entity
        const focalX = w * 0.84, focalY = h * 0.44;
        ctx.fillStyle = 'rgba(9, 9, 11, 0.22)';
        const pulse = Math.floor(now / 95);
        for (let k = 0; k < 18; k++) {
          const ang = (k / 18) * Math.PI * 2 + ((pulse % 2) * 0.02);
          const spread = 0.035;
          const innerR = 95 + ((k * 19) % 45);
          ctx.beginPath();
          ctx.moveTo(focalX + Math.cos(ang) * innerR, focalY + Math.sin(ang) * innerR);
          ctx.lineTo(focalX + Math.cos(ang - spread) * 620, focalY + Math.sin(ang - spread) * 620);
          ctx.lineTo(focalX + Math.cos(ang + spread) * 620, focalY + Math.sin(ang + spread) * 620);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      });

      // 03. KUUVAHKI / NORDIC AURORA GEOMAGNETIC FLUID SHADER
      $$('canvas[data-persona-canvas="aurora"]').forEach(cvs => {
        const rect = cvs.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dpr = Math.min(2,window.devicePixelRatio || 1);
        if (cvs.width !== Math.round(rect.width * dpr) || cvs.height !== Math.round(rect.height * dpr)) {
          cvs.width = Math.round(rect.width * dpr);
          cvs.height = Math.round(rect.height * dpr);
        }
        const ctx = cvs.getContext('2d');
        ctx.clearRect(0,0,cvs.width,cvs.height);
        ctx.save();
        ctx.scale(dpr, dpr);
        const w = rect.width, h = rect.height;

        // Calculate magnetic cursor pull relative to card
        const stageRect = $('#boards')?.getBoundingClientRect();
        let pullX = 0, pullY = 0;
        if (pointer.active && stageRect) {
          const localX = pointer.x - (rect.left - stageRect.left);
          const localY = pointer.y - (rect.top - stageRect.top);
          pullX = Math.max(-18, Math.min(18, (localX - w * 0.35) * 0.06));
          pullY = Math.max(-14, Math.min(14, (localY - h * 0.48) * 0.06));
          const cardEl = cvs.closest('.persona-aurora-card');
          if (cardEl) {
            cardEl.style.setProperty('--mag-x', `${(pullX * 0.32).toFixed(1)}px`);
            cardEl.style.setProperty('--mag-y', `${(pullY * 0.32).toFixed(1)}px`);
          }
        }

        // Flowing Aurora Borealis Curtains
        for (let band = 0; band < 3; band++) {
          ctx.beginPath();
          const baseY = h * (0.25 + band * 0.18);
          ctx.moveTo(0, h);
          for (let x = 0; x <= w; x += 16) {
            const y = baseY +
              Math.sin(x * 0.012 + now * 0.0014 + band * 1.4) * 28 +
              Math.cos(x * 0.024 - now * 0.001 + band) * 14 +
              pullY * 0.7;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(w, h);
          ctx.closePath();
          const ag = ctx.createLinearGradient(0, baseY - 40, 0, h);
          if (band === 0) {
            ag.addColorStop(0, 'rgba(52, 211, 153, 0.26)');
            ag.addColorStop(1, 'rgba(6, 182, 212, 0)');
          } else if (band === 1) {
            ag.addColorStop(0, 'rgba(34, 211, 238, 0.22)');
            ag.addColorStop(1, 'rgba(129, 140, 248, 0)');
          } else {
            ag.addColorStop(0, 'rgba(167, 139, 250, 0.18)');
            ag.addColorStop(1, 'rgba(5, 10, 25, 0)');
          }
          ctx.fillStyle = ag;
          ctx.fill();
        }

        // Lunar Singularity Core & Tilted 3D Geomagnetic Orbital Rings
        const coreX = w * 0.28 + pullX * 0.8;
        const coreY = h * 0.45 + pullY * 0.8;

        for (let r = 1; r <= 5; r++) {
          const rx = 38 + r * 26;
          const ry = 15 + r * 10;
          const tilt = -0.42 + Math.sin(now * 0.0008 + r * 0.4) * 0.06 + pullX * 0.004;
          ctx.save();
          ctx.translate(coreX, coreY);
          ctx.rotate(tilt);
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.strokeStyle = r % 2 === 0
            ? `rgba(52, 211, 153, ${0.42 - r * 0.05})`
            : `rgba(56, 189, 248, ${0.46 - r * 0.05})`;
          ctx.lineWidth = 1.25;
          ctx.stroke();

          // Orbiting Magnetic Flux Satellite
          const orbAng = now * (0.0012 + r * 0.00025) * (r % 2 ? 1 : -1) + r;
          const ox = Math.cos(orbAng) * rx;
          const oy = Math.sin(orbAng) * ry;
          ctx.beginPath();
          ctx.arc(ox, oy, 2.4, 0, Math.PI * 2);
          ctx.fillStyle = '#A7F3D0';
          ctx.fill();
          ctx.restore();
        }

        // Eclipsed Dark Lunar Core with Corona Glow
        const corona = ctx.createRadialGradient(coreX, coreY, 16, coreX, coreY, 44);
        corona.addColorStop(0, 'rgba(52, 211, 153, 0.55)');
        corona.addColorStop(0.5, 'rgba(56, 189, 248, 0.18)');
        corona.addColorStop(1, 'rgba(5, 10, 25, 0)');
        ctx.fillStyle = corona;
        ctx.beginPath();
        ctx.arc(coreX, coreY, 44, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(coreX, coreY, 21, 0, Math.PI * 2);
        ctx.fillStyle = '#040712';
        ctx.fill();
        ctx.strokeStyle = 'rgba(110, 231, 183, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      });

      // 03B. AURORA DOTTED BIOLUMINESCENT WAVE INSIDE POD
      $$('canvas[data-persona-canvas="aurora-wave"]').forEach(cvs => {
        const rect = cvs.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dpr = Math.min(2,window.devicePixelRatio || 1);
        if (cvs.width !== Math.round(rect.width * dpr) || cvs.height !== Math.round(rect.height * dpr)) {
          cvs.width = Math.round(rect.width * dpr);
          cvs.height = Math.round(rect.height * dpr);
        }
        const ctx = cvs.getContext('2d');
        ctx.clearRect(0,0,cvs.width,cvs.height);
        ctx.save();
        ctx.scale(dpr, dpr);
        const w = rect.width, h = rect.height;

        const values=JSON.parse(cvs.dataset.values);
        const min=Math.min(...values),range=Math.max(...values)-min||1;
        ctx.clearRect(0,0,w,h);
        for(let x=4;x<=w-4;x+=5){
          const index=(x-4)/Math.max(1,w-8)*(values.length-1);
          const lo=Math.floor(index),hi=Math.min(lo+1,values.length-1);
          const value=values[lo]+(values[hi]-values[lo])*(index-lo);
          const y=h-8-(value-min)/range*(h-16);
          for(let dot=-2;dot<=2;dot++){
            ctx.fillStyle=dot===0?'#8fffd8':'rgba(68,210,200,.33)';
            ctx.beginPath();ctx.arc(x,y+dot*3,1.45,0,Math.PI*2);ctx.fill();
          }
        }
        ctx.restore();
      });

      // 04. PERSIAN GIRIH STAR-POLYGON & MIRROR-MOSAIC GEMSTONE SHADER
      $$('canvas[data-persona-canvas="persian"]').forEach(cvs => {
        const rect = cvs.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dpr = Math.min(2,window.devicePixelRatio || 1);
        if (cvs.width !== Math.round(rect.width * dpr) || cvs.height !== Math.round(rect.height * dpr)) {
          cvs.width = Math.round(rect.width * dpr);
          cvs.height = Math.round(rect.height * dpr);
        }
        const ctx = cvs.getContext('2d');
        ctx.clearRect(0,0,cvs.width,cvs.height);
        ctx.save();
        ctx.scale(dpr, dpr);
        const w = rect.width, h = rect.height;

        // Subtle tiled turquoise & lapis mosaic border grid
        const tile = 24;
        const lightAng = now * 0.0015 + (pointer.active ? pointer.x * 0.008 : 0);
        for (let gx = 0; gx < w; gx += tile) {
          for (let gy = 0; gy < h; gy += tile) {
            const shimmer = 0.5 + 0.5 * Math.sin(lightAng + (gx * 0.05) + (gy * 0.07));
            ctx.fillStyle = ((gx + gy) / tile) % 2 === 0
              ? `rgba(13, 148, 136, ${0.12 + shimmer * 0.16})`
              : `rgba(15, 37, 87, ${0.28 + shimmer * 0.14})`;
            ctx.fillRect(gx, gy, tile - 1, tile - 1);
          }
        }

        // Grand 12-Pointed Girih Shamsa Mandala centered on Left Courtyard
        const mx = w * 0.24, my = h * 0.56;
        const petals = 12;
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(now * 0.00018);

        // Outer Emerald & Lapis Kite Ring
        for (let i = 0; i < petals; i++) {
          const a = (Math.PI * 2 * i) / petals;
          const glint = 0.5 + 0.5 * Math.cos(a * 2 - lightAng * 1.6);
          ctx.save();
          ctx.rotate(a);

          // Outer Turquoise/Emerald Faceted Kite
          ctx.beginPath();
          ctx.moveTo(0, -44);
          ctx.lineTo(19, -86);
          ctx.lineTo(0, -124);
          ctx.lineTo(-19, -86);
          ctx.closePath();
          ctx.fillStyle = i % 2 === 0
            ? `rgba(16, 185, 129, ${0.55 + glint * 0.38})`
            : `rgba(20, 184, 166, ${0.48 + glint * 0.38})`;
          ctx.fill();
          ctx.strokeStyle = '#FBBF24';
          ctx.lineWidth = 1.3;
          ctx.stroke();

          // Middle Lapis & Ruby Rhombus
          ctx.beginPath();
          ctx.moveTo(0, -20);
          ctx.lineTo(12, -48);
          ctx.lineTo(0, -72);
          ctx.lineTo(-12, -48);
          ctx.closePath();
          ctx.fillStyle = i % 3 === 0
            ? `rgba(190, 18, 60, ${0.65 + glint * 0.3})`
            : `rgba(29, 78, 216, ${0.62 + glint * 0.3})`;
          ctx.fill();
          ctx.strokeStyle = '#FDE68A';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
        }

        // Central 24K Gold & Cut-Diamond Shamsa Rosette
        ctx.beginPath();
        for (let i = 0; i < petals * 2; i++) {
          const r = i % 2 === 0 ? 26 : 12;
          const a = (Math.PI * i) / petals;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = '#F59E0B';
        ctx.fill();
        ctx.strokeStyle = '#FFFBEB';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
        ctx.restore();
      });
    }


let frame=0,last=-100;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function tick(now){
  frame=0;
  if(document.hidden||!document.querySelector('.mv-surface canvas'))return;
  if(now-last>=40||reduced.matches){renderActivePersonaCanvases(reduced.matches?1200:now);last=now}
  if(!reduced.matches)frame=requestAnimationFrame(tick);
}
function fit(surface){
  const design=surface.firstElementChild;
  if(!design||!surface.clientWidth)return;
  const reading=surface.dataset.skeleton==='workspace'&&surface.closest('#fusionPanel');
  const nominal=reading?surface.clientWidth:Math.max(560,surface.clientWidth);
  design.style.width=nominal+'px';
  design.style.zoom=surface.clientWidth/nominal;
}
const watched=new Set(),sizing=new ResizeObserver(entries=>entries.forEach(e=>fit(e.target)));
function wake(){
  for(const surface of watched)if(!surface.isConnected){sizing.unobserve(surface);watched.delete(surface)}
  document.querySelectorAll('.mv-surface').forEach(surface=>{
    if(!watched.has(surface)){watched.add(surface);sizing.observe(surface);fit(surface)}
  });
  if(!frame)frame=requestAnimationFrame(tick);
}
document.addEventListener('visibilitychange',wake);reduced.addEventListener('change',wake);
function transition(style){
  if(reduced.matches)return;
  document.querySelectorAll('#boards .fu-frame').forEach(host=>{
    const rect=host.getBoundingClientRect();
    if(!rect.width||!rect.height||rect.bottom<=0||rect.top>=innerHeight)return;
    const canvas=document.createElement('canvas');
    canvas.className='mv-transition';
    canvas.setAttribute('aria-hidden','true');
    host.append(canvas);
    const dpr=Math.min(2,devicePixelRatio||1);
    canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);
    const ctx=canvas.getContext('2d');
    ctx.scale(dpr,dpr);
    const particles = [];
    const count = 24;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.28;
      const speed = 140 + Math.random() * 180;
      particles.push({
        angle,
        speed,
        size: 5 + Math.random() * 11,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 8,
        bandY: Math.random() * rect.height,
        bandH: 4 + Math.random() * 22
      });
    }
    const fx={style,particles,cx:rect.width/2,cy:rect.height/2,skeleton:host.querySelector('.mv-surface')?.dataset.skeleton||(host.querySelector('.fu-route')?'timeline':host.querySelector('.fu-versus')?'versus':'hero')};
    const start=performance.now();
    function paint(now){
      if(!canvas.isConnected)return;
      // rAF can deliver a frame timestamp earlier than the click that scheduled it.
      const t=Math.max(0,(now-start)/540);
      if(t>=1||reduced.matches){canvas.remove();return}
      ctx.clearRect(0,0,rect.width,rect.height);
      const ease = 1 - Math.pow(1 - t, 3);
      const fade = 1 - t;

      // Intent-Synced Vector Overlay: Opposing Clash (S3 Versus) & Directional Streaks (S2 Timeline)
      if (fx.skeleton === 'versus') {
        const meetX = rect.width / 2;
        const leftFront = meetX * ease;
        const rightFront = rect.width - meetX * ease;
        ctx.strokeStyle = `rgba(255, 230, 0, ${fade * 0.8})`;
        ctx.lineWidth = 4 * fade;
        ctx.beginPath();
        ctx.moveTo(0, fx.cy); ctx.lineTo(leftFront, fx.cy);
        ctx.moveTo(rect.width, fx.cy); ctx.lineTo(rightFront, fx.cy);
        ctx.stroke();
      } else if (fx.skeleton === 'timeline') {
        ctx.strokeStyle = `rgba(52, 211, 153, ${fade * 0.55})`;
        ctx.lineWidth = 2.5 * fade;
        for (let lane = -2; lane <= 2; lane++) {
          const ly = fx.cy + lane * 38;
          ctx.beginPath();
          ctx.moveTo(rect.width * 0.15, ly);
          ctx.lineTo(rect.width * (0.15 + 0.72 * ease), ly);
          ctx.stroke();
        }
      }

      if (fx.style === 'persona') {
        // All-Out-Attack Diagonal Katana Slash + Flying Manga Polygons
        if (t < 0.16) {
          ctx.fillStyle = `rgba(230, 0, 18, ${(0.16 - t) * 2.2})`;
          ctx.fillRect(0, 0, rect.width, rect.height);
        }
        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 255, ${fade})`;
        ctx.lineWidth = 16 * fade;
        ctx.beginPath();
        ctx.moveTo(fx.cx - 320 * ease, fx.cy + 140 * ease);
        ctx.lineTo(fx.cx + 320 * ease, fx.cy - 140 * ease);
        ctx.stroke();

        fx.particles.forEach((p, idx) => {
          const px = fx.cx + Math.cos(p.angle) * p.speed * ease;
          const py = fx.cy + Math.sin(p.angle) * p.speed * ease;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(p.rot + p.vRot * t);
          ctx.fillStyle = idx % 3 === 0 ? '#E60012' : idx % 3 === 1 ? '#09090B' : '#FFFFFF';
          ctx.globalAlpha = fade;
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.lineTo(p.size * 0.85, p.size * 0.7);
          ctx.lineTo(-p.size * 0.9, p.size * 0.4);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        });
        ctx.restore();
      } else if (fx.style === 'vaporwave') {
        // VHS Chromatic Glitch Bands + Expanding Neon Synth Horizon Ring
        fx.particles.slice(0, 14).forEach((p, idx) => {
          ctx.fillStyle = idx % 2 === 0
            ? `rgba(255, 42, 133, ${fade * 0.42})`
            : `rgba(1, 205, 254, ${fade * 0.42})`;
          const bw = (120 + p.speed) * (1 - ease * 0.5);
          const bx = fx.cx + Math.cos(p.angle) * 180 * ease - bw / 2;
          ctx.fillRect(bx, p.bandY, bw, p.bandH * fade);
        });
        ctx.strokeStyle = `rgba(1, 205, 254, ${fade * 0.85})`;
        ctx.lineWidth = 3 * fade;
        ctx.beginPath();
        ctx.ellipse(fx.cx, fx.cy, 280 * ease, 110 * ease, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.style === 'aurora') {
        // Geomagnetic Singularity Shockwave + Spiral Bioluminescent Orbs
        const r = 240 * ease;
        const ring = ctx.createRadialGradient(fx.cx, fx.cy, r * 0.65, fx.cx, fx.cy, r);
        ring.addColorStop(0, 'rgba(52, 211, 153, 0)');
        ring.addColorStop(0.7, `rgba(52, 211, 153, ${fade * 0.35})`);
        ring.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = ring;
        ctx.beginPath();
        ctx.arc(fx.cx, fx.cy, r, 0, Math.PI * 2);
        ctx.fill();

        fx.particles.forEach((p, idx) => {
          const spiralAng = p.angle + ease * 2.2;
          const dist = p.speed * 0.85 * ease;
          const px = fx.cx + Math.cos(spiralAng) * dist;
          const py = fx.cy + Math.sin(spiralAng) * dist * 0.68;
          ctx.fillStyle = idx % 2 === 0 ? `rgba(52, 211, 153, ${fade})` : `rgba(56, 189, 248, ${fade})`;
          ctx.beginPath();
          ctx.arc(px, py, p.size * 0.32, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (fx.style === 'persian') {
        // Kaleidoscopic Golden 12-Pointed Star Mandala & Jewel Shards
        ctx.save();
        ctx.translate(fx.cx, fx.cy);
        ctx.rotate(ease * 0.85);
        ctx.strokeStyle = `rgba(251, 191, 36, ${fade * 0.88})`;
        ctx.lineWidth = 2.2 * fade;
        const rad = 180 * ease;
        ctx.beginPath();
        for (let s = 0; s < 24; s++) {
          const sr = s % 2 === 0 ? rad : rad * 0.54;
          const sa = (Math.PI * s) / 12;
          if (s === 0) ctx.moveTo(Math.cos(sa) * sr, Math.sin(sa) * sr);
          else ctx.lineTo(Math.cos(sa) * sr, Math.sin(sa) * sr);
        }
        ctx.closePath();
        ctx.stroke();

        fx.particles.forEach((p, idx) => {
          const dist = p.speed * 0.8 * ease;
          const px = Math.cos(p.angle) * dist;
          const py = Math.sin(p.angle) * dist;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(p.angle + Math.PI / 4);
          ctx.fillStyle = idx % 3 === 0 ? '#10B981' : idx % 3 === 1 ? '#F59E0B' : '#0EA5E9';
          ctx.globalAlpha = fade;
          const d = p.size * 0.55;
          ctx.beginPath();
          ctx.moveTo(0, -d); ctx.lineTo(d * 0.7, 0); ctx.lineTo(0, d); ctx.lineTo(-d * 0.7, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        });
        ctx.restore();
      } else {
        // Alabaster Clean Prism Ring
        ctx.strokeStyle = `rgba(15, 23, 42, ${fade * 0.25})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(fx.cx, fx.cy, 220 * ease, 0, Math.PI * 2);
        ctx.stroke();
      }
      requestAnimationFrame(paint);
    }
    requestAnimationFrame(paint);
  });
}
return {wake,transition};
})();
