import React, { useEffect, useRef, useState } from 'react';
import { Flame, Pause, Play, RotateCcw, SlidersHorizontal, Trophy, Zap } from 'lucide-react';
import {
  drawBlitzMatchBall,
  drawBlitzPlayerAtScreen,
} from '../../../game/blitzVisualBridge';
import {
  getEffectiveCanvasDpr,
  useGraphicsSettings,
  type GraphicsSettings,
} from '../../../game/graphicsSettings';
import {
  STREET_ARENA_CATALOG,
  STREET_DIFFICULTY_CONFIGS,
  STREET_TEAM_PRESETS,
  createStreetFootballMatch,
  getStreetArenaSpec,
  getStreetMatchMvp,
  stepStreetFootballMatch,
  type StreetArenaId,
  type StreetArenaSpec,
  type StreetDifficulty,
  type StreetMatchMode,
  type StreetMatchState,
} from '../../../game/openWorld/streetFootballEngine';
import { playActivitySfx, type ActivityCompletionPayload } from '../../../game/openWorld/activities';
import { GraphicsSettingsPanel } from '../../menu/GraphicsSettingsPanel';

interface StreetFootballGameProps {
  mode: StreetMatchMode;
  defaultArenaId?: StreetArenaId;
  playerName: string;
  playerOverall: number;
  playerSkinTone?: string;
  playerHairColor?: string;
  onFinish: (payload: ActivityCompletionPayload) => void;
  onExit: () => void;
}

interface ProjectedPoint25D {
  x: number;
  y: number;
  scale: number;
}

interface CameraViewOffset {
  panX: number;
  zoom: number;
  shakeX: number;
  shakeY: number;
}

function projectStreetPoint(
  wx: number,
  wy: number,
  wz: number,
  st: StreetMatchState,
  viewW: number,
  viewH: number,
  cam?: CameraViewOffset
): ProjectedPoint25D {
  const topY = viewH * 0.255;
  const botY = viewH * 0.905;
  const tRaw = wy / st.pitchH;
  const tPersp = tRaw >= 0 ? Math.pow(tRaw, 1.07) : -Math.pow(-tRaw, 1.07);
  const sy = topY + tPersp * (botY - topY);

  const perspScale = 0.8 + tRaw * 0.28;
  const baseSpanW = viewW * 0.84;
  const pan = cam?.panX ?? 0;
  const xNorm = (wx - st.pitchW * 0.5 - pan) / st.pitchW;
  const sx = viewW * 0.5 + xNorm * baseSpanW * perspScale;

  const baseEntityScale = Math.min(viewW / 1060, viewH / 590);
  const scale = baseEntityScale * perspScale;
  return {
    x: sx,
    y: sy - wz * scale * 0.92,
    scale,
  };
}

function drawArenaEnvironmentBackdrop(
  ctx: CanvasRenderingContext2D,
  st: StreetMatchState,
  arena: StreetArenaSpec,
  viewW: number,
  viewH: number,
  nowSec: number,
  gfx: GraphicsSettings,
  cam: CameraViewOffset
): void {
  const horizonY = viewH * 0.255;
  const highFx = gfx.visualEffects !== 'low';
  const highEnv = gfx.environmentalDetail === 'high' || gfx.environmentalDetail === 'ultra';

  // 1. Sky backdrop gradient tailored per arena
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 34);
  skyGrad.addColorStop(0, arena.skyTop);
  skyGrad.addColorStop(1, arena.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, viewW, horizonY + 34);

  // Outer surround apron behind & around the court
  const apronGrad = ctx.createLinearGradient(0, horizonY - 4, 0, viewH);
  if (arena.id === 'sports_centre') {
    apronGrad.addColorStop(0, '#14532d');
    apronGrad.addColorStop(1, '#0b2216');
  } else if (arena.id === 'rooftop_court') {
    apronGrad.addColorStop(0, '#334155');
    apronGrad.addColorStop(1, '#111827');
  } else if (arena.id === 'night_street') {
    apronGrad.addColorStop(0, '#0b1120');
    apronGrad.addColorStop(1, '#020617');
  } else {
    apronGrad.addColorStop(0, '#273242');
    apronGrad.addColorStop(1, '#0f172a');
  }
  ctx.fillStyle = apronGrad;
  ctx.fillRect(0, horizonY - 4, viewW, viewH - horizonY + 4);

  // 2. Arena-specific skyline with subtle parallax pan
  const para = -cam.panX * 0.16;
  ctx.save();
  ctx.translate(para, 0);
  if (arena.id === 'urban_cage') {
    const blocks = [
      { x: -0.05, w: 0.18, h: 112, col: '#7c2d12' },
      { x: 0.13, w: 0.16, h: 86, col: '#57534e' },
      { x: 0.29, w: 0.19, h: 124, col: '#9a3412' },
      { x: 0.48, w: 0.17, h: 98, col: '#475569' },
      { x: 0.65, w: 0.19, h: 118, col: '#7f1d1d' },
      { x: 0.84, w: 0.22, h: 94, col: '#334155' },
    ];
    for (const b of blocks) {
      const bx = b.x * viewW;
      const bw = b.w * viewW;
      const by = horizonY - b.h;
      ctx.fillStyle = b.col;
      ctx.fillRect(bx, by, bw - 3, b.h + 4);
      ctx.fillStyle = 'rgba(15,23,42,0.28)';
      ctx.fillRect(bx + bw - 14, by, 11, b.h + 4);
      if (highEnv) {
        ctx.fillStyle = 'rgba(203,213,225,0.42)';
        for (let wy = by + 12; wy < horizonY - 14; wy += 20) {
          for (let wx = bx + 10; wx < bx + bw - 22; wx += 22) {
            ctx.fillRect(wx, wy, 10, 12);
          }
        }
      }
    }
    ctx.fillStyle = '#334155';
    ctx.fillRect(-40, horizonY - 24, viewW + 80, 24);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(viewW * 0.18, horizonY - 18, viewW * 0.14, 7);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(viewW * 0.44, horizonY - 20, viewW * 0.16, 8);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(viewW * 0.69, horizonY - 17, viewW * 0.13, 7);
  } else if (arena.id === 'neighbourhood_court') {
    for (let i = 0; i < 6; i++) {
      const hx = (i * 0.17 + 0.01) * viewW;
      const hw = viewW * 0.14;
      const hh = 68 + (i % 2) * 14;
      const hy = horizonY - hh;
      ctx.fillStyle = i % 2 === 0 ? '#b45309' : '#d6d3d1';
      ctx.fillRect(hx, hy, hw, hh);
      ctx.fillStyle = i % 2 === 0 ? '#451a03' : '#475569';
      ctx.beginPath();
      ctx.moveTo(hx - 6, hy);
      ctx.lineTo(hx + hw * 0.5, hy - 26);
      ctx.lineTo(hx + hw + 6, hy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(hx + hw * 0.18, hy + 14, hw * 0.22, 16);
      ctx.fillRect(hx + hw * 0.6, hy + 14, hw * 0.22, 16);
    }
    for (const txFrac of [0.09, 0.29, 0.51, 0.72, 0.91]) {
      const tx = txFrac * viewW;
      ctx.fillStyle = '#5c3c24';
      ctx.fillRect(tx - 4, horizonY - 34, 8, 34);
      ctx.fillStyle = '#166534';
      ctx.beginPath();
      ctx.arc(tx, horizonY - 46, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(tx - 6, horizonY - 52, 14, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (arena.id === 'rooftop_court') {
    const sunX = viewW * 0.74;
    const sunY = horizonY * 0.44;
    if (highFx) {
      const sunHalo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 155);
      sunHalo.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
      sunHalo.addColorStop(0.4, 'rgba(251, 146, 60, 0.35)');
      sunHalo.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = sunHalo;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 155, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 22, 0, Math.PI * 2);
    ctx.fill();

    const skyline = [0.55, 0.78, 0.42, 0.92, 0.64, 0.84, 0.48, 0.72, 0.96, 0.58, 0.76, 0.45];
    const colW = viewW / skyline.length;
    skyline.forEach((hFrac, idx) => {
      const bh = hFrac * (horizonY * 0.82);
      const bx = idx * colW;
      ctx.fillStyle = idx % 2 === 0 ? '#1e1b4b' : '#312e81';
      ctx.fillRect(bx + 2, horizonY - bh, colW - 5, bh);
      if (highEnv) {
        ctx.fillStyle = 'rgba(253, 224, 71, 0.3)';
        for (let wy = horizonY - bh + 8; wy < horizonY - 12; wy += 11) {
          ctx.fillRect(bx + 7, wy, colW - 15, 3);
        }
      }
    });
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-40, horizonY - 14, viewW + 80, 14);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-40, horizonY - 16, viewW + 80, 3);
  } else if (arena.id === 'sports_centre') {
    const hallX = viewW * 0.22;
    const hallW = viewW * 0.56;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(hallX, horizonY - 78, hallW, 78);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(hallX - 12, horizonY - 86, hallW + 24, 12);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(hallX + 18, horizonY - 56, hallW - 36, 36);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(hallX + 26, horizonY - 52, hallW * 0.28, 12);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(viewW * 0.36, horizonY - 79, viewW * 0.28, 16);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BLITZ 5-A-SIDE SPORTS ARENA', viewW * 0.5, horizonY - 71);

    for (const txFrac of [0.06, 0.14, 0.85, 0.94]) {
      const tx = txFrac * viewW;
      ctx.fillStyle = '#5c3c24';
      ctx.fillRect(tx - 4, horizonY - 36, 8, 36);
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.arc(tx, horizonY - 48, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(tx - 6, horizonY - 54, 13, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    if (highFx) {
      ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
      for (let s = 0; s < 28; s++) {
        const sx = ((s * 97 + 41) % 100) * 0.01 * viewW;
        const sy = ((s * 53 + 13) % 80) * 0.01 * (horizonY * 0.72);
        ctx.fillRect(sx, sy, s % 3 === 0 ? 2 : 1.3, s % 3 === 0 ? 2 : 1.3);
      }
    }
    for (let i = 0; i < 9; i++) {
      const bx = (i / 9) * viewW;
      const bw = viewW / 9 - 4;
      const bh = 55 + ((i * 37) % 62);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(bx, horizonY - bh, bw, bh);
      for (let wy = horizonY - bh + 10; wy < horizonY - 12; wy += 14) {
        for (let wx = bx + 8; wx < bx + bw - 12; wx += 16) {
          if ((i + Math.floor(wy)) % 3 !== 0) {
            ctx.fillStyle = (wx + wy) % 5 === 0 ? '#38bdf8' : '#fde047';
            ctx.fillRect(wx, wy, 7, 7);
          }
        }
      }
    }
  }
  ctx.restore();

  // 3. Trapezoidal 2.5D Court Surface
  const tl = projectStreetPoint(0, 0, 0, st, viewW, viewH, cam);
  const tr = projectStreetPoint(st.pitchW, 0, 0, st, viewW, viewH, cam);
  const br = projectStreetPoint(st.pitchW, st.pitchH, 0, st, viewW, viewH, cam);
  const bl = projectStreetPoint(0, st.pitchH, 0, st, viewW, viewH, cam);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y);
  ctx.lineTo(tr.x, tr.y);
  ctx.lineTo(br.x, br.y);
  ctx.lineTo(bl.x, bl.y);
  ctx.closePath();
  ctx.fillStyle = arena.courtPrimary;
  ctx.fill();
  ctx.clip();

  if (arena.surface === 'turf') {
    const stripes = st.mode === '5v5' ? 12 : 10;
    for (let i = 0; i < stripes; i += 2) {
      const x0 = (i / stripes) * st.pitchW;
      const x1 = ((i + 1) / stripes) * st.pitchW;
      const a = projectStreetPoint(x0, 0, 0, st, viewW, viewH, cam);
      const b = projectStreetPoint(x1, 0, 0, st, viewW, viewH, cam);
      const c = projectStreetPoint(x1, st.pitchH, 0, st, viewW, viewH, cam);
      const d = projectStreetPoint(x0, st.pitchH, 0, st, viewW, viewH, cam);
      ctx.fillStyle = arena.courtSecondary;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fill();
    }
    // Subtle worn goalmouth sheen on turf
    for (const gx of [46, st.pitchW - 46]) {
      const gp = projectStreetPoint(gx, st.pitchH * 0.5, 0, st, viewW, viewH, cam);
      ctx.fillStyle = 'rgba(214, 180, 128, 0.14)';
      ctx.beginPath();
      ctx.ellipse(gp.x, gp.y, 44 * gp.scale, 36 * gp.scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (arena.surface === 'acrylic') {
    const pad = 26;
    const iTL = projectStreetPoint(pad, pad, 0, st, viewW, viewH, cam);
    const iTR = projectStreetPoint(st.pitchW - pad, pad, 0, st, viewW, viewH, cam);
    const iBR = projectStreetPoint(st.pitchW - pad, st.pitchH - pad, 0, st, viewW, viewH, cam);
    const iBL = projectStreetPoint(pad, st.pitchH - pad, 0, st, viewW, viewH, cam);
    ctx.fillStyle = arena.courtSecondary;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.fillStyle = arena.courtPrimary;
    ctx.beginPath();
    ctx.moveTo(iTL.x, iTL.y);
    ctx.lineTo(iTR.x, iTR.y);
    ctx.lineTo(iBR.x, iBR.y);
    ctx.lineTo(iBL.x, iBL.y);
    ctx.closePath();
    ctx.fill();
  } else {
    // Concrete slabs + subtle urban wear
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.lineWidth = 1.4;
    for (let gx = st.pitchW / 6; gx < st.pitchW; gx += st.pitchW / 6) {
      const p0 = projectStreetPoint(gx, 0, 0, st, viewW, viewH, cam);
      const p1 = projectStreetPoint(gx, st.pitchH, 0, st, viewW, viewH, cam);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
    const midL = projectStreetPoint(0, st.pitchH * 0.5, 0, st, viewW, viewH, cam);
    const midR = projectStreetPoint(st.pitchW, st.pitchH * 0.5, 0, st, viewW, viewH, cam);
    ctx.beginPath();
    ctx.moveTo(midL.x, midL.y);
    ctx.lineTo(midR.x, midR.y);
    ctx.stroke();
    // Subtle floodlight pools on Night Street
    if (arena.id === 'night_street' && highFx) {
      for (const lx of [st.pitchW * 0.25, st.pitchW * 0.75]) {
        const lp = projectStreetPoint(lx, st.pitchH * 0.5, 0, st, viewW, viewH, cam);
        const pool = ctx.createRadialGradient(lp.x, lp.y, 10, lp.x, lp.y, 180 * lp.scale);
        pool.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
        pool.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = pool;
        ctx.beginPath();
        ctx.arc(lp.x, lp.y, 180 * lp.scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Crisp perspective court markings
  const strokePoly = (pts: Array<[number, number]>, close = false) => {
    ctx.beginPath();
    pts.forEach(([wx, wy], i) => {
      const p = projectStreetPoint(wx, wy, 0, st, viewW, viewH, cam);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    if (close) ctx.closePath();
    ctx.stroke();
  };

  ctx.strokeStyle = arena.lineColor;
  ctx.lineWidth = 2.6;
  strokePoly(
    [
      [6, 6],
      [st.pitchW - 6, 6],
      [st.pitchW - 6, st.pitchH - 6],
      [6, st.pitchH - 6],
    ],
    true
  );
  // Halfway line
  strokePoly([
    [st.pitchW * 0.5, 6],
    [st.pitchW * 0.5, st.pitchH - 6],
  ]);

  // Center circle + kick-off spot
  const cRad = st.mode === '5v5' ? 66 : 52;
  ctx.beginPath();
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const p = projectStreetPoint(
      st.pitchW * 0.5 + Math.cos(a) * cRad,
      st.pitchH * 0.5 + Math.sin(a) * cRad,
      0,
      st,
      viewW,
      viewH,
      cam
    );
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();

  const centerSpot = projectStreetPoint(st.pitchW * 0.5, st.pitchH * 0.5, 0, st, viewW, viewH, cam);
  ctx.fillStyle = arena.lineColor;
  ctx.beginPath();
  ctx.arc(centerSpot.x, centerSpot.y, 4 * centerSpot.scale, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes & spots
  const boxW = st.mode === '5v5' ? 124 : 86;
  const boxHalfH = st.goalHalfH + 36;
  strokePoly(
    [
      [6, st.pitchH * 0.5 - boxHalfH],
      [6 + boxW, st.pitchH * 0.5 - boxHalfH],
      [6 + boxW, st.pitchH * 0.5 + boxHalfH],
      [6, st.pitchH * 0.5 + boxHalfH],
    ],
    false
  );
  strokePoly(
    [
      [st.pitchW - 6, st.pitchH * 0.5 - boxHalfH],
      [st.pitchW - 6 - boxW, st.pitchH * 0.5 - boxHalfH],
      [st.pitchW - 6 - boxW, st.pitchH * 0.5 + boxHalfH],
      [st.pitchW - 6, st.pitchH * 0.5 + boxHalfH],
    ],
    false
  );
  // Penalty spots
  for (const px of [6 + boxW * 0.68, st.pitchW - 6 - boxW * 0.68]) {
    const pp = projectStreetPoint(px, st.pitchH * 0.5, 0, st, viewW, viewH, cam);
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, 3.2 * pp.scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle corner arcs for 5v5 Futsal Lines mode
  if (!st.wallRebounds) {
    const arcR = 22;
    const corners: Array<[number, number, number, number]> = [
      [6, 6, 0, Math.PI * 0.5],
      [st.pitchW - 6, 6, Math.PI * 0.5, Math.PI],
      [st.pitchW - 6, st.pitchH - 6, Math.PI, Math.PI * 1.5],
      [6, st.pitchH - 6, Math.PI * 1.5, Math.PI * 2],
    ];
    for (const [cx, cy, a0, a1] of corners) {
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const a = a0 + ((a1 - a0) * i) / 8;
        const p = projectStreetPoint(cx + Math.cos(a) * arcR, cy + Math.sin(a) * arcR, 0, st, viewW, viewH, cam);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
  }

  // Wall-bounce shockwave ripples inside court boundary
  for (const r of st.wallRipples) {
    const rp = projectStreetPoint(r.x, r.y, 0, st, viewW, viewH, cam);
    const prog = 1 - r.life / r.maxLife;
    ctx.save();
    ctx.globalAlpha = Math.max(0, (1 - prog) * 0.85);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 3 * rp.scale;
    ctx.beginPath();
    ctx.ellipse(rp.x, rp.y, (10 + prog * 34) * rp.scale, (6 + prog * 20) * rp.scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 4. Back Fence / Cage Wall
  const fenceH =
    arena.id === 'urban_cage' || arena.id === 'night_street'
      ? 62
      : arena.id === 'rooftop_court'
        ? 54
        : 40;
  const fTL = projectStreetPoint(0, 0, fenceH, st, viewW, viewH, cam);
  const fTR = projectStreetPoint(st.pitchW, 0, fenceH, st, viewW, viewH, cam);

  ctx.save();
  ctx.fillStyle =
    arena.id === 'night_street' ? 'rgba(15, 23, 42, 0.42)' : 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y);
  ctx.lineTo(tr.x, tr.y);
  ctx.lineTo(fTR.x, fTR.y);
  ctx.lineTo(fTL.x, fTL.y);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = arena.fenceColor;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(fTL.x, fTL.y);
  ctx.lineTo(fTR.x, fTR.y);
  ctx.stroke();

  const posts = 10;
  for (let i = 0; i <= posts; i++) {
    const px = (i / posts) * st.pitchW;
    const pBot = projectStreetPoint(px, 0, 0, st, viewW, viewH, cam);
    const pTop = projectStreetPoint(px, 0, fenceH, st, viewW, viewH, cam);
    ctx.beginPath();
    ctx.moveTo(pBot.x, pBot.y);
    ctx.lineTo(pTop.x, pTop.y);
    ctx.stroke();
  }
  if (highEnv) {
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.2)';
    ctx.lineWidth = 0.85;
    for (let i = 0; i < posts; i++) {
      const x0 = (i / posts) * st.pitchW;
      const x1 = ((i + 1) / posts) * st.pitchW;
      const b0 = projectStreetPoint(x0, 0, 0, st, viewW, viewH, cam);
      const t1 = projectStreetPoint(x1, 0, fenceH, st, viewW, viewH, cam);
      const t0 = projectStreetPoint(x0, 0, fenceH, st, viewW, viewH, cam);
      const b1 = projectStreetPoint(x1, 0, 0, st, viewW, viewH, cam);
      ctx.beginPath();
      ctx.moveTo(b0.x, b0.y);
      ctx.lineTo(t1.x, t1.y);
      ctx.moveTo(t0.x, t0.y);
      ctx.lineTo(b1.x, b1.y);
      ctx.stroke();
    }
  }

  // Live Cage Rebound Rails glow when boards are active
  if (st.wallRebounds) {
    ctx.strokeStyle =
      arena.id === 'night_street' ? 'rgba(56, 189, 248, 0.78)' : 'rgba(251, 191, 36, 0.78)';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.stroke();
  }
  ctx.restore();

  // 5. Far-side cheering spectators
  const showCrowdCount =
    gfx.crowdQuality === 'low'
      ? Math.ceil(st.spectators.length * 0.45)
      : gfx.crowdQuality === 'medium'
        ? Math.ceil(st.spectators.length * 0.75)
        : st.spectators.length;

  for (let i = 0; i < Math.min(showCrowdCount, st.spectators.length); i++) {
    const sp = st.spectators[i];
    if (sp.y > 0) continue;
    const pt = projectStreetPoint(sp.x, -16, 0, st, viewW, viewH, cam);
    const bounce =
      st.phase === 'goal_celebration'
        ? Math.abs(Math.sin(nowSec * 12 + sp.cheerPhase)) * 8 * pt.scale
        : Math.sin(nowSec * 2.2 + sp.cheerPhase) * 1.2 * pt.scale;
    const sc = pt.scale;
    ctx.fillStyle = sp.shirt;
    ctx.beginPath();
    ctx.roundRect(pt.x - 7 * sc, pt.y - 20 * sc - bounce, 14 * sc, 15 * sc, 4 * sc);
    ctx.fill();
    ctx.fillStyle = sp.skin;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y - 25 * sc - bounce, 5.2 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = sp.hair;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y - 26.8 * sc - bounce, 5.1 * sc, Math.PI, Math.PI * 2);
    ctx.fill();
  }

  // 6. Floodlights
  if (arena.id === 'night_street' || arena.id === 'urban_cage' || arena.id === 'rooftop_court') {
    const lit = arena.lightingMode !== 'day';
    const floodPositions = [
      [st.pitchW * 0.08, -6],
      [st.pitchW * 0.92, -6],
    ];
    for (const [fx, fy] of floodPositions) {
      const fBase = projectStreetPoint(fx, fy, 0, st, viewW, viewH, cam);
      const fTop = projectStreetPoint(fx, fy, 118, st, viewW, viewH, cam);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(fBase.x, fBase.y);
      ctx.lineTo(fTop.x, fTop.y);
      ctx.stroke();

      ctx.fillStyle = lit ? '#fef9c3' : '#cbd5e1';
      ctx.fillRect(fTop.x - 14, fTop.y - 4, 28, 7);

      if (lit && highFx) {
        const cone = ctx.createRadialGradient(
          fTop.x,
          fTop.y + 8,
          6,
          fTop.x,
          fTop.y + 120,
          arena.id === 'night_street' ? 260 : 170
        );
        cone.addColorStop(
          0,
          arena.id === 'night_street' ? 'rgba(224, 242, 254, 0.34)' : 'rgba(254, 240, 138, 0.18)'
        );
        cone.addColorStop(1, 'rgba(224, 242, 254, 0)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.arc(fTop.x, fTop.y + 90, arena.id === 'night_street' ? 245 : 165, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawPerspectiveGoal(
  ctx: CanvasRenderingContext2D,
  st: StreetMatchState,
  side: 'left' | 'right',
  viewW: number,
  viewH: number,
  nowSec: number,
  cam: CameraViewOffset
): void {
  const gx = side === 'left' ? 0 : st.pitchW;
  const depth = side === 'left' ? -36 : 36;
  const goalH = 54;
  const topY = st.pitchH * 0.5 - st.goalHalfH;
  const botY = st.pitchH * 0.5 + st.goalHalfH;
  const rippleAmp = side === 'left' ? st.netRipple.left : st.netRipple.right;
  const rippleY = side === 'left' ? st.netRipple.leftY : st.netRipple.rightY;
  const billow =
    rippleAmp > 0.01
      ? Math.sin(nowSec * 36) * 14 * rippleAmp * (side === 'left' ? -1 : 1)
      : 0;

  const fTopG = projectStreetPoint(gx, topY, 0, st, viewW, viewH, cam);
  const fBotG = projectStreetPoint(gx, botY, 0, st, viewW, viewH, cam);
  const fTopH = projectStreetPoint(gx, topY, goalH, st, viewW, viewH, cam);
  const fBotH = projectStreetPoint(gx, botY, goalH, st, viewW, viewH, cam);

  const bTopG = projectStreetPoint(gx + depth, topY, 0, st, viewW, viewH, cam);
  const bBotG = projectStreetPoint(gx + depth, botY, 0, st, viewW, viewH, cam);
  const bTopH = projectStreetPoint(gx + depth * 0.8, topY, goalH * 0.92, st, viewW, viewH, cam);
  const bBotH = projectStreetPoint(gx + depth * 0.8, botY, goalH * 0.92, st, viewW, viewH, cam);

  ctx.save();
  // Darkened goal interior depth shadow so the ball pops
  ctx.fillStyle = 'rgba(2, 6, 23, 0.34)';
  ctx.beginPath();
  ctx.moveTo(bTopG.x, bTopG.y);
  ctx.lineTo(bBotG.x, bBotG.y);
  ctx.lineTo(bBotH.x, bBotH.y);
  ctx.lineTo(bTopH.x, bTopH.y);
  ctx.closePath();
  ctx.fill();

  // Translucent net roof
  ctx.fillStyle = 'rgba(241, 245, 249, 0.14)';
  ctx.beginPath();
  ctx.moveTo(fTopH.x, fTopH.y);
  ctx.lineTo(fBotH.x, fBotH.y);
  ctx.lineTo(bBotH.x, bBotH.y);
  ctx.lineTo(bTopH.x, bTopH.y);
  ctx.closePath();
  ctx.fill();

  // Woven billowing net mesh
  ctx.strokeStyle = rippleAmp > 0.1 ? 'rgba(255, 255, 255, 0.72)' : 'rgba(226, 232, 240, 0.44)';
  ctx.lineWidth = 0.95;
  for (let i = 1; i <= 6; i++) {
    const f = i / 7;
    const ny = topY + (botY - topY) * f;
    const distFactor = Math.max(0, 1 - Math.abs(ny - rippleY) / (st.goalHalfH * 1.1));
    const pushX = billow * distFactor;
    const pA = projectStreetPoint(gx, ny, goalH, st, viewW, viewH, cam);
    const pB = projectStreetPoint(gx + depth * 0.8 + pushX, ny, goalH * 0.92, st, viewW, viewH, cam);
    const pC = projectStreetPoint(gx + depth + pushX * 0.85, ny, 0, st, viewW, viewH, cam);
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(pB.x, pB.y);
    ctx.lineTo(pC.x, pC.y);
    ctx.stroke();
  }
  for (let i = 1; i <= 3; i++) {
    const hz = (i / 4) * goalH;
    const hA = projectStreetPoint(gx + depth * 0.88 + billow * 0.55, topY, hz, st, viewW, viewH, cam);
    const hB = projectStreetPoint(gx + depth * 0.88 + billow * 0.55, botY, hz, st, viewW, viewH, cam);
    ctx.beginPath();
    ctx.moveTo(hA.x, hA.y);
    ctx.lineTo(hB.x, hB.y);
    ctx.stroke();
  }

  // Rear stanchions
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(fTopG.x, fTopG.y);
  ctx.lineTo(bTopG.x, bTopG.y);
  ctx.lineTo(bTopH.x, bTopH.y);
  ctx.lineTo(fTopH.x, fTopH.y);
  ctx.moveTo(fBotG.x, fBotG.y);
  ctx.lineTo(bBotG.x, bBotG.y);
  ctx.lineTo(bBotH.x, bBotH.y);
  ctx.lineTo(fBotH.x, fBotH.y);
  ctx.stroke();

  // Metallic goalposts & crossbar with crisp shadow + glint
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(fTopG.x, fTopG.y);
  ctx.lineTo(fTopH.x, fTopH.y);
  ctx.lineTo(fBotH.x, fBotH.y);
  ctx.lineTo(fBotG.x, fBotG.y);
  ctx.stroke();

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(fTopG.x, fTopG.y);
  ctx.lineTo(fTopH.x, fTopH.y);
  ctx.lineTo(fBotH.x, fBotH.y);
  ctx.lineTo(fBotG.x, fBotG.y);
  ctx.stroke();
  ctx.restore();
}

function drawMinimap(
  ctx: CanvasRenderingContext2D,
  st: StreetMatchState,
  viewW: number,
  viewH: number
): void {
  const mw = st.mode === '5v5' ? 148 : 126;
  const mh = st.mode === '5v5' ? 84 : 78;
  const mx = viewW * 0.5 - mw * 0.5;
  const my = viewH - mh - 10;

  ctx.save();
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(mx, my, mw, mh, 7);
  ctx.fill();
  ctx.stroke();

  // Halfway line & center circle
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(mx + mw * 0.5, my + 2);
  ctx.lineTo(mx + mw * 0.5, my + mh - 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mx + mw * 0.5, my + mh * 0.5, 9, 0, Math.PI * 2);
  ctx.stroke();

  for (const p of st.players) {
    const px = mx + 5 + (p.x / st.pitchW) * (mw - 10);
    const py = my + 5 + (p.y / st.pitchH) * (mh - 10);
    const isCtrl = p.id === st.controlledPlayerId;
    ctx.fillStyle =
      p.team === 'home' ? (p.isGk ? '#facc15' : st.homeTeam.primary) : p.isGk ? '#c084fc' : st.awayTeam.primary;
    ctx.beginPath();
    ctx.arc(px, py, isCtrl ? 4.2 : 3.1, 0, Math.PI * 2);
    ctx.fill();
    if (isCtrl) {
      ctx.strokeStyle = '#38e8ff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  const bx = mx + 5 + (st.ball.x / st.pitchW) * (mw - 10);
  const by = my + 5 + (st.ball.y / st.pitchH) * (mh - 10);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx, by, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export const StreetFootballGame: React.FC<StreetFootballGameProps> = ({
  mode: initialMode,
  defaultArenaId,
  playerName,
  playerOverall,
  playerSkinTone,
  playerHairColor,
  onFinish,
  onExit,
}) => {
  const { settings: gfxSettings } = useGraphicsSettings();
  const gfxRef = useRef(gfxSettings);
  gfxRef.current = gfxSettings;

  const [stage, setStage] = useState<'team_select' | 'live' | 'recap'>('team_select');
  const [selectedMode, setSelectedMode] = useState<StreetMatchMode>(initialMode);
  const [arenaId, setArenaId] = useState<StreetArenaId>(
    defaultArenaId ?? (initialMode === '5v5' ? 'sports_centre' : 'urban_cage')
  );
  const [difficulty, setDifficulty] = useState<StreetDifficulty>('regular');
  const [durationSec, setDurationSec] = useState<number>(initialMode === '5v5' ? 120 : 90);
  const [wallsOverride, setWallsOverride] = useState<boolean>(initialMode === '3v3');
  const [goldenGoal, setGoldenGoal] = useState<boolean>(true);
  const [homeTeamId, setHomeTeamId] = useState<string>(
    initialMode === '5v5' ? STREET_TEAM_PRESETS[0].id : STREET_TEAM_PRESETS[1].id
  );
  const [awayTeamId, setAwayTeamId] = useState<string>(STREET_TEAM_PRESETS[3].id);
  const [paused, setPaused] = useState(false);
  const [showGfxPanel, setShowGfxPanel] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const matchRef = useRef<StreetMatchState | null>(null);
  const camRef = useRef<{ panX: number; zoom: number }>({ panX: 0, zoom: 1 });
  const keysRef = useRef<Set<string>>(new Set());
  const joyVecRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const joyOriginRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const inputRef = useRef({
    sprint: false,
    passQueued: false,
    throughQueued: false,
    skillQueued: false,
    shootCharging: false,
    shootChargeSec: 0,
    shootReleaseQueued: false,
    shootReleasePower: 0.5,
  });
  const [joyVisual, setJoyVisual] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hudSnap, setHudSnap] = useState({
    homeScore: 0,
    awayScore: 0,
    timeSec: initialMode === '5v5' ? 120 : 90,
    inGoldenGoal: false,
    banner: '',
    userGoals: 0,
    skillReady: true,
    stamina: 100,
  });

  const handleModeSwitch = (next: StreetMatchMode) => {
    setSelectedMode(next);
    setDurationSec(next === '5v5' ? 120 : 90);
    setWallsOverride(next === '3v3');
    setArenaId(next === '5v5' ? 'sports_centre' : 'urban_cage');
  };

  const handleArenaSelect = (nextArena: StreetArenaId) => {
    setArenaId(nextArena);
    const spec = getStreetArenaSpec(nextArena);
    if (selectedMode === '5v5') {
      setWallsOverride(spec.wallReboundsDefault);
    }
  };

  const startMatch = () => {
    const safeAway =
      awayTeamId === homeTeamId
        ? STREET_TEAM_PRESETS.find((t) => t.id !== homeTeamId)!.id
        : awayTeamId;
    matchRef.current = createStreetFootballMatch({
      mode: selectedMode,
      arenaId,
      difficulty,
      durationSec,
      scoreLimit: selectedMode === '3v3' ? 5 : null,
      wallRebounds: wallsOverride,
      goldenGoalEnabled: goldenGoal,
      homeTeamId,
      awayTeamId: safeAway,
      userPlayerName: playerName,
      userOverall: playerOverall,
      userSkinTone: playerSkinTone,
      userHairColor: playerHairColor,
    });
    camRef.current = { panX: 0, zoom: 1 };
    inputRef.current = {
      sprint: false,
      passQueued: false,
      throughQueued: false,
      skillQueued: false,
      shootCharging: false,
      shootChargeSec: 0,
      shootReleaseQueued: false,
      shootReleasePower: 0.5,
    };
    setPaused(false);
    setShowGfxPanel(false);
    playActivitySfx('whistle');
    setStage('live');
  };

  const finishAndExit = () => {
    const st = matchRef.current;
    if (!st) {
      onExit();
      return;
    }
    const outcome =
      st.homeScore > st.awayScore ? 'win' : st.homeScore === st.awayScore ? 'draw' : 'loss';
    const arena = getStreetArenaSpec(st.arenaId);
    onFinish({
      activityId: selectedMode === '5v5' ? 'street_5v5' : 'street_3v3',
      outcome,
      score:
        st.homeScore * 100 +
        st.stats.userGoals * 50 +
        st.stats.userAssists * 30 +
        st.stats.skillBeats * 20 +
        st.stats.teamTackles * 15,
      scoreLabel: `${st.homeTeam.shortName} ${st.homeScore} – ${st.awayScore} ${st.awayTeam.shortName}`,
      summaryLine: `${arena.name} · ${selectedMode.toUpperCase()} · Goals: ${st.stats.userGoals} · Assists: ${st.stats.userAssists} · Shots: ${st.stats.teamShots} · Saves: ${st.stats.teamSaves}`,
      streetGoalsScored: st.stats.userGoals,
      streetAssists: st.stats.userAssists,
    });
  };

  // Keyboard bindings (hold Space/K to charge shot, tap for snap shot, E for skill, Q for through ball)
  useEffect(() => {
    if (stage !== 'live') return;
    const onDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.repeat) return;
      if (e.code === 'Escape') {
        setPaused((p) => !p);
        return;
      }
      keysRef.current.add(e.code);
      if (e.code === 'KeyX' || e.code === 'KeyJ') inputRef.current.passQueued = true;
      if (e.code === 'KeyQ') inputRef.current.throughQueued = true;
      if (e.code === 'KeyE') inputRef.current.skillQueued = true;
      if (e.code === 'Space' || e.code === 'KeyK') {
        const st = matchRef.current;
        const ctrl = st?.players.find((p) => p.id === st.controlledPlayerId);
        if (st && ctrl && st.ball.ownerId === ctrl.id) {
          inputRef.current.shootCharging = true;
          inputRef.current.shootChargeSec = 0;
        } else {
          // Instant tackle when defending
          inputRef.current.shootReleaseQueued = true;
          inputRef.current.shootReleasePower = 0.5;
        }
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      if (e.code === 'Space' || e.code === 'KeyK') {
        if (inputRef.current.shootCharging) {
          const pwr = Math.min(1, 0.35 + inputRef.current.shootChargeSec * 1.15);
          inputRef.current.shootReleasePower = pwr;
          inputRef.current.shootReleaseQueued = true;
          inputRef.current.shootCharging = false;
          inputRef.current.shootChargeSec = 0;
        }
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      keysRef.current.clear();
    };
  }, [stage]);

  // 60fps Football Blitz 2.5D Broadcast simulation & renderer
  useEffect(() => {
    if (stage !== 'live' || !matchRef.current) return;
    let rafId = 0;
    let lastTime = performance.now();
    let hudTick = 0;

    const LOGICAL_W = 1040;
    const LOGICAL_H = 580;

    const renderArena = (ctx: CanvasRenderingContext2D, st: StreetMatchState, nowSec: number) => {
      const gfx = gfxRef.current;
      const arena = getStreetArenaSpec(st.arenaId);

      // Subtle dynamic broadcast camera pan & goal zoom + impact shake
      const targetPan = Math.max(-52, Math.min(52, (st.ball.x - st.pitchW * 0.5) * 0.14));
      camRef.current.panX += (targetPan - camRef.current.panX) * 0.08;
      const targetZoom = 1 + st.goalZoom * 0.055;
      camRef.current.zoom += (targetZoom - camRef.current.zoom) * 0.12;
      const shakeMag = st.shakeTrauma * st.shakeTrauma * 9;
      const cam: CameraViewOffset = {
        panX: camRef.current.panX,
        zoom: camRef.current.zoom,
        shakeX: (Math.random() - 0.5) * 2 * shakeMag,
        shakeY: (Math.random() - 0.5) * 2 * shakeMag,
      };

      ctx.save();
      ctx.translate(LOGICAL_W * 0.5 + cam.shakeX, LOGICAL_H * 0.5 + cam.shakeY);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-LOGICAL_W * 0.5, -LOGICAL_H * 0.5);

      // 1. Arena backdrop, skyline, court & fence
      drawArenaEnvironmentBackdrop(ctx, st, arena, LOGICAL_W, LOGICAL_H, nowSec, gfx, cam);

      // 2. Depth-sorted Goals, Players & Ball
      type DrawTask = { y: number; draw: () => void };
      const drawQueue: DrawTask[] = [];

      drawQueue.push({
        y: st.pitchH * 0.5 - st.goalHalfH * 0.4,
        draw: () => {
          drawPerspectiveGoal(ctx, st, 'left', LOGICAL_W, LOGICAL_H, nowSec, cam);
          drawPerspectiveGoal(ctx, st, 'right', LOGICAL_W, LOGICAL_H, nowSec, cam);
        },
      });

      const highBall = gfx.textureQuality === 'high' || gfx.textureQuality === 'ultra';

      for (const p of st.players) {
        const team = p.team === 'home' ? st.homeTeam : st.awayTeam;
        const isCtrl = p.id === st.controlledPlayerId;
        const isPassTarget = p.id === st.passPreviewPlayerId && st.phase === 'playing';
        const pt = projectStreetPoint(p.x, p.y, 0, st, LOGICAL_W, LOGICAL_H, cam);
        const isScorer = st.phase === 'goal_celebration' && st.scorerPlayerId === p.id;
        const isCelebratingMate =
          st.phase === 'goal_celebration' &&
          !isScorer &&
          ((st.lastGoalBanner?.startsWith('GOAL!') && p.team === 'home') ||
            (st.lastGoalBanner?.startsWith('AWAY') && p.team === 'away'));

        drawQueue.push({
          y: p.y,
          draw: () => {
            // Subtle pass-target preview ring on receiver
            if (isPassTarget) {
              ctx.save();
              ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
              ctx.setLineDash([5, 4]);
              ctx.lineWidth = Math.max(1.5, 2 * pt.scale);
              ctx.beginPath();
              ctx.ellipse(pt.x, pt.y + 1, 18 * pt.scale, 8.5 * pt.scale, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }

            // Controlled player ground ring + stamina arc + shot power bar
            if (isCtrl) {
              const pulse = 1 + Math.sin(nowSec * 6) * 0.04;
              const ringColor = p.skillTimer > 0 ? '#fde047' : '#38e8ff';
              ctx.save();
              ctx.strokeStyle = ringColor;
              ctx.lineWidth = Math.max(2, 2.7 * pt.scale);
              ctx.beginPath();
              ctx.ellipse(
                pt.x,
                pt.y + 1,
                21 * pt.scale * pulse,
                10 * pt.scale * pulse,
                0,
                0,
                Math.PI * 2
              );
              ctx.stroke();
              ctx.fillStyle = p.skillTimer > 0 ? 'rgba(250, 204, 21, 0.22)' : 'rgba(56, 189, 248, 0.16)';
              ctx.fill();

              // Compact stamina bar under feet
              const barW = 34 * pt.scale;
              const barH = 3.6 * pt.scale;
              const bx = pt.x - barW * 0.5;
              const by = pt.y + 12 * pt.scale;
              ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
              ctx.fillRect(bx, by, barW, barH);
              const stamFrac = p.stamina / 100;
              ctx.fillStyle =
                stamFrac > 0.45 ? '#34d399' : stamFrac > 0.22 ? '#fbbf24' : '#fb7185';
              ctx.fillRect(bx, by, barW * stamFrac, barH);

              // Shot charge bar when holding Shoot
              if (st.chargeRatio > 0.02) {
                const cy = by + barH + 3;
                ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
                ctx.fillRect(bx, cy, barW, barH + 1.5);
                ctx.fillStyle =
                  st.chargeRatio >= 0.72
                    ? '#f97316'
                    : st.chargeRatio >= 0.48
                      ? '#fde047'
                      : '#38bdf8';
                ctx.fillRect(bx, cy, barW * st.chargeRatio, barH + 1.5);
              }
              ctx.restore();
            }

            drawBlitzPlayerAtScreen(ctx, {
              id: p.id,
              name: p.name,
              number: p.shirtNumber,
              x: pt.x,
              y: pt.y,
              scale: pt.scale * 0.96,
              facing: p.facing,
              vx: p.vx,
              vy: p.vy,
              runCycle: p.walkPhase,
              animSpeed: p.animSpeed,
              isGk: p.isGk,
              skinTone: p.skinTone,
              hairColor: p.hairColor,
              kitPrimary: p.isGk ? (p.team === 'home' ? '#facc15' : '#a855f7') : team.primary,
              kitSecondary: p.isGk ? '#0f172a' : team.secondary,
              kitShorts: team.shorts,
              kickAnim: p.kickAnim,
              kickDuration: p.kickDuration,
              kickStyle: p.kickStyle,
              standingTackleAnim: p.standingTackleAnim,
              isSlideTackling: p.isSlideTackling,
              tackleTimer: p.tackleTimer,
              tackleDirX: p.tackleDirX,
              tackleDirY: p.tackleDirY,
              diveTimer: p.diveTimer,
              diveDuration: p.diveDuration,
              diveDirY: p.diveDirY,
              celebrationId: isScorer ? st.activeCelebrationId : null,
              celebrationElapsed: st.celebrationElapsed,
              celebrationDuration: 2.0,
              celebrationPose: isScorer ? 'scorer' : isCelebratingMate ? 'arms_up' : null,
              timeSec: nowSec,
              lightingMode: arena.lightingMode,
              graphics: gfx,
            });

            if (isCtrl || p.isUserStar) {
              const headY = pt.y - 54 * pt.scale;
              ctx.save();
              if (isCtrl) {
                const tri = 6.5 * pt.scale;
                ctx.fillStyle = p.skillCooldown <= 0 ? '#38e8ff' : '#94a3b8';
                ctx.strokeStyle = '#0f172a';
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.moveTo(pt.x, headY + tri);
                ctx.lineTo(pt.x - tri * 0.85, headY - tri * 0.35);
                ctx.lineTo(pt.x + tri * 0.85, headY - tri * 0.35);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
              }
              ctx.font = `800 ${Math.max(10, Math.round(12 * pt.scale))}px "Plus Jakarta Sans", sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'bottom';
              ctx.strokeStyle = 'rgba(2, 6, 23, 0.88)';
              ctx.lineWidth = 3;
              ctx.strokeText(p.name, pt.x, headY - 4);
              ctx.fillStyle = isCtrl ? '#ffffff' : '#fde047';
              ctx.fillText(p.name, pt.x, headY - 4);
              ctx.restore();
            }
          },
        });
      }

      // Ball speed trail ribbon on power shots & crosses
      if (st.ballTrail.length > 1 && gfx.visualEffects !== 'low') {
        drawQueue.push({
          y: st.ball.y - 0.5,
          draw: () => {
            ctx.save();
            for (let i = 0; i < st.ballTrail.length; i++) {
              const tr = st.ballTrail[i];
              const tp = projectStreetPoint(tr.x, tr.y, tr.z * 0.72, st, LOGICAL_W, LOGICAL_H, cam);
              const frac = (i + 1) / st.ballTrail.length;
              ctx.globalAlpha = Math.max(0, tr.alpha * frac * 0.42);
              ctx.fillStyle = st.ball.lastShotPower >= 0.72 ? '#fb923c' : '#e0f2fe';
              ctx.beginPath();
              ctx.arc(tp.x, tp.y, (3 + frac * 4.5) * tp.scale, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          },
        });
      }

      // Pro Match Ball
      const b = st.ball;
      const bGround = projectStreetPoint(b.x, b.y, 0, st, LOGICAL_W, LOGICAL_H, cam);
      drawQueue.push({
        y: b.y + 1,
        draw: () => {
          drawBlitzMatchBall(ctx, {
            x: bGround.x,
            y: bGround.y,
            loftPx: b.z * bGround.scale * 0.72,
            radius: 7.4 * bGround.scale,
            rotation: b.spin,
            highDetail: highBall,
            accentColor: arena.id === 'night_street' ? '#38bdf8' : '#0284c7',
          });
        },
      });

      drawQueue.sort((a, bItem) => a.y - bItem.y);
      for (const item of drawQueue) item.draw();

      // Impact particles (sparks, turf blades, goal confetti)
      for (const pt of st.particles) {
        const pp = projectStreetPoint(pt.x, pt.y, pt.z, st, LOGICAL_W, LOGICAL_H, cam);
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, pt.size * pp.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Foreground cheering spectators framing the near corners
      for (const sp of st.spectators) {
        if (sp.y <= st.pitchH) continue;
        const pt = projectStreetPoint(sp.x, st.pitchH + 28, 0, st, LOGICAL_W, LOGICAL_H, cam);
        const bounce =
          st.phase === 'goal_celebration'
            ? Math.abs(Math.sin(nowSec * 12 + sp.cheerPhase)) * 8 * pt.scale
            : 0;
        const sc = pt.scale * 0.96;
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = sp.shirt;
        ctx.beginPath();
        ctx.roundRect(pt.x - 8 * sc, pt.y - 20 * sc - bounce, 16 * sc, 16 * sc, 4 * sc);
        ctx.fill();
        ctx.fillStyle = sp.hair;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y - 26 * sc - bounce, 6 * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Floating stylish pitch callouts
      for (const c of st.callouts) {
        const cp = projectStreetPoint(c.x, c.y, 26, st, LOGICAL_W, LOGICAL_H, cam);
        const alpha = Math.min(1, (c.life / c.maxLife) * 2.2);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '900 18px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = 'rgba(2, 6, 23, 0.92)';
        ctx.lineWidth = 4;
        ctx.strokeText(c.text, cp.x, cp.y);
        ctx.fillStyle = c.color;
        ctx.fillText(c.text, cp.x, cp.y);
        ctx.restore();
      }

      // 3. Atmospheric Lighting Overlay
      if (gfx.visualEffects !== 'low') {
        if (arena.lightingMode === 'dusk') {
          const duskGrad = ctx.createLinearGradient(0, 0, LOGICAL_W, LOGICAL_H);
          duskGrad.addColorStop(0, 'rgba(249, 115, 22, 0.14)');
          duskGrad.addColorStop(1, 'rgba(49, 46, 129, 0.12)');
          ctx.fillStyle = duskGrad;
          ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        } else if (arena.lightingMode === 'night') {
          const nightVig = ctx.createRadialGradient(
            LOGICAL_W * 0.5,
            LOGICAL_H * 0.56,
            LOGICAL_W * 0.22,
            LOGICAL_W * 0.5,
            LOGICAL_H * 0.56,
            LOGICAL_W * 0.65
          );
          nightVig.addColorStop(0, 'rgba(0,0,0,0)');
          nightVig.addColorStop(1, 'rgba(2, 6, 23, 0.42)');
          ctx.fillStyle = nightVig;
          ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        }
      }

      ctx.restore();

      // 4. Compact Broadcast Minimap Radar
      drawMinimap(ctx, st, LOGICAL_W, LOGICAL_H);
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const st = matchRef.current!;

      if (!pausedRef.current) {
        const keys = keysRef.current;
        let mx = joyVecRef.current.x;
        let my = joyVecRef.current.y;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
        if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
        const mag = Math.hypot(mx, my);
        if (mag > 1) {
          mx /= mag;
          my /= mag;
        }

        const inp = inputRef.current;
        if (inp.shootCharging) {
          inp.shootChargeSec = Math.min(0.75, inp.shootChargeSec + dt);
        }
        const chargeRatio = inp.shootCharging ? Math.min(1, inp.shootChargeSec / 0.62) : 0;
        const sprint = inp.sprint || keys.has('ShiftLeft') || keys.has('ShiftRight');
        const passPressed = inp.passQueued;
        const throughPressed = inp.throughQueued;
        const skillPressed = inp.skillQueued;
        const shootPressed = inp.shootReleaseQueued;
        const shotPower = inp.shootReleasePower;

        inp.passQueued = false;
        inp.throughQueued = false;
        inp.skillQueued = false;
        inp.shootReleaseQueued = false;

        stepStreetFootballMatch(
          st,
          {
            moveX: mx,
            moveY: my,
            sprint,
            passPressed,
            throughPressed,
            skillPressed,
            shootPressed,
            shotPower,
            chargeRatio,
          },
          dt
        );

        for (const ev of st.events) {
          if (ev.kind === 'goal') {
            playActivitySfx('goal');
            playActivitySfx('net_swish');
            playActivitySfx('crowd_cheer');
          } else if (ev.kind === 'power_shot') {
            playActivitySfx('kick', { pitchScale: 0.86, intensity: 1.3 });
          } else if (ev.kind === 'kick') playActivitySfx('kick');
          else if (ev.kind === 'wall_bounce') playActivitySfx('rim', { intensity: 0.85 });
          else if (ev.kind === 'post') playActivitySfx('crossbar');
          else if (ev.kind === 'save_parry') playActivitySfx('save_parry');
          else if (ev.kind === 'save') playActivitySfx('save_parry', { intensity: 0.78 });
          else if (ev.kind === 'skill') playActivitySfx('trick_flick');
          else if (ev.kind === 'crowd_gasp') playActivitySfx('crowd_gasp');
          else if (ev.kind === 'whistle') playActivitySfx('whistle');
          else if (ev.kind === 'tackle') playActivitySfx('tackle');
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = getEffectiveCanvasDpr(gfxRef.current);
        const targetW = Math.round(LOGICAL_W * dpr);
        const targetH = Math.round(LOGICAL_H * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderArena(ctx, st, now / 1000);
          ctx.restore();
        }
      }

      hudTick += dt;
      if (hudTick >= 0.1 || st.phase === 'finished') {
        hudTick = 0;
        const ctrl = st.players.find((p) => p.id === st.controlledPlayerId);
        setHudSnap({
          homeScore: st.homeScore,
          awayScore: st.awayScore,
          timeSec: Math.ceil(st.timeRemainingSec),
          inGoldenGoal: st.inGoldenGoal,
          banner: st.bannerTimer > 0 && st.lastGoalBanner ? st.lastGoalBanner : '',
          userGoals: st.stats.userGoals,
          skillReady: (ctrl?.skillCooldown ?? 0) <= 0,
          stamina: Math.round(ctrl?.stamina ?? 100),
        });
      }

      if (st.phase === 'finished') {
        setStage('recap');
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [stage]);

  // Pre-match Arena + Match Setup Screen
  if (stage === 'team_select') {
    const selectedArena = getStreetArenaSpec(arenaId);
    const homeTeam = STREET_TEAM_PRESETS.find((t) => t.id === homeTeamId) ?? STREET_TEAM_PRESETS[0];
    const awayTeam =
      STREET_TEAM_PRESETS.find((t) => t.id === awayTeamId && t.id !== homeTeam.id) ??
      STREET_TEAM_PRESETS.find((t) => t.id !== homeTeam.id)!;

    return (
      <div className="flex flex-col gap-3.5 max-w-4xl mx-auto">
        {/* Format Toggle: 3v3 Cage vs 5v5 Match */}
        <div className="grid grid-cols-2 gap-2.5">
          {(['3v3', '5v5'] as StreetMatchMode[]).map((m) => {
            const active = selectedMode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => handleModeSwitch(m)}
                className={`p-3 rounded-xl border text-left transition ${
                  active
                    ? m === '5v5'
                      ? 'bg-emerald-500/15 border-emerald-400 ring-1 ring-emerald-400/40'
                      : 'bg-amber-500/15 border-amber-400 ring-1 ring-amber-400/40'
                    : 'bg-slate-900/80 border-slate-700/80 hover:border-slate-500'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm sm:text-base font-black text-white tracking-tight">
                    {m === '5v5' ? '5v5 STREET MATCH' : '3v3 CAGE FOOTBALL'}
                  </span>
                  <span
                    className={`text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded ${
                      m === '5v5' ? 'bg-emerald-500/25 text-emerald-300' : 'bg-amber-500/25 text-amber-300'
                    }`}
                  >
                    {m === '5v5' ? '1-2-1 · GK' : 'First to 5'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  {m === '5v5'
                    ? 'Full 5-a-side diamond · diving keepers, kick-ins, corners & Golden Goal'
                    : 'High-tempo cage triangle · live wall rebounds, wall-passes & skill beats'}
                </div>
              </button>
            );
          })}
        </div>

        {/* 5 Distinct Street Environments */}
        <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-3.5">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="text-[11px] font-black uppercase tracking-widest text-amber-300">
              Select Arena · {selectedArena.name}
            </div>
            <span className="text-[11px] font-mono uppercase text-slate-400">
              {selectedArena.lightingMode} · {selectedArena.surface}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {STREET_ARENA_CATALOG.map((arena) => {
              const active = arena.id === arenaId;
              return (
                <button
                  key={arena.id}
                  type="button"
                  onClick={() => handleArenaSelect(arena.id)}
                  className={`text-left p-2 rounded-xl border transition flex flex-col gap-1.5 ${
                    active
                      ? 'bg-slate-800 border-emerald-400 ring-1 ring-emerald-400/40'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div
                    className="w-full h-5 rounded-md border border-white/20"
                    style={{
                      background: `linear-gradient(135deg, ${arena.skyTop} 0%, ${arena.previewPrimary} 55%, ${arena.previewAccent} 100%)`,
                    }}
                  />
                  <div className="text-[11px] font-black text-white leading-tight">
                    {arena.name}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Match Rules Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-900/80 border border-slate-700/80 rounded-xl p-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Difficulty</div>
            <div className="grid grid-cols-2 gap-1">
              {(['rookie', 'regular', 'pro', 'legend'] as StreetDifficulty[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDifficulty(d)}
                  className={`py-1 rounded-md text-[10px] font-black uppercase border ${
                    difficulty === d
                      ? 'bg-sky-500 text-slate-950 border-sky-300'
                      : 'bg-slate-950/60 text-slate-300 border-slate-800'
                  }`}
                >
                  {STREET_DIFFICULTY_CONFIGS[d].label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Match Length</div>
            <div className="flex gap-1">
              {[90, 120, 180].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setDurationSec(sec)}
                  className={`flex-1 py-1.5 rounded-md text-[10px] font-black border ${
                    durationSec === sec
                      ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                      : 'bg-slate-950/60 text-slate-300 border-slate-800'
                  }`}
                >
                  {sec === 90 ? '90s' : `${sec / 60}m`}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Perimeter</div>
            <button
              type="button"
              onClick={() => setWallsOverride((v) => !v)}
              className={`w-full py-1.5 rounded-md text-[11px] font-black border ${
                wallsOverride
                  ? 'bg-amber-500/20 text-amber-300 border-amber-400/60'
                  : 'bg-sky-500/20 text-sky-300 border-sky-400/60'
              }`}
            >
              {wallsOverride ? 'Live Cage Walls' : 'Kick-Ins & Corners'}
            </button>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Tie-Breaker</div>
            <button
              type="button"
              onClick={() => setGoldenGoal((v) => !v)}
              className={`w-full py-1.5 rounded-md text-[11px] font-black border ${
                goldenGoal
                  ? 'bg-rose-500/20 text-rose-300 border-rose-400/60'
                  : 'bg-slate-950/60 text-slate-400 border-slate-700'
              }`}
            >
              {goldenGoal ? 'Golden Goal ON' : 'Draw Allowed'}
            </button>
          </div>
        </div>

        {/* Home & Away Squad Selection */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="bg-slate-900/80 border border-slate-700 rounded-xl p-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-300 mb-2">
              <span>Your Squad (#10 {playerName})</span>
              <span className="text-[10px] font-mono text-emerald-300">
                {selectedMode === '5v5' ? 'GK · DEF · 2×WING · PIVOT' : 'SWP · MID · FIN'}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {STREET_TEAM_PRESETS.map((team) => (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => {
                    setHomeTeamId(team.id);
                    if (awayTeamId === team.id) {
                      setAwayTeamId(STREET_TEAM_PRESETS.find((t) => t.id !== team.id)!.id);
                    }
                  }}
                  className={`w-full min-h-[38px] px-3 rounded-lg flex items-center justify-between border text-xs font-semibold ${
                    homeTeam.id === team.id
                      ? 'bg-slate-800 border-emerald-400 text-white'
                      : 'bg-slate-950/60 border-slate-800 text-slate-300'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="w-3.5 h-3.5 rounded-sm border border-white/60"
                      style={{ backgroundColor: team.primary }}
                    />
                    {team.name}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">{team.shortName}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-700 rounded-xl p-3">
            <div className="text-xs font-bold text-slate-300 mb-2">Opponent Street Crew</div>
            <div className="grid grid-cols-1 gap-1.5">
              {STREET_TEAM_PRESETS.filter((t) => t.id !== homeTeam.id).map((team) => (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => setAwayTeamId(team.id)}
                  className={`w-full min-h-[38px] px-3 rounded-lg flex items-center justify-between border text-xs font-semibold ${
                    awayTeam.id === team.id
                      ? 'bg-slate-800 border-amber-400 text-white'
                      : 'bg-slate-950/60 border-slate-800 text-slate-300'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="w-3.5 h-3.5 rounded-sm border border-white/60"
                      style={{ backgroundColor: team.primary }}
                    />
                    {team.name}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">{team.shortName}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={startMatch}
            className="flex-1 min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm tracking-wide shadow-lg"
          >
            Kick Off {selectedMode.toUpperCase()} · {selectedArena.name}
          </button>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[48px] px-5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-semibold"
          >
            Back
          </button>
        </div>
      </div>
    );
  }

  // Post-match Full-Time Recap Screen
  if (stage === 'recap' && matchRef.current) {
    const st = matchRef.current;
    const mvp = getStreetMatchMvp(st);
    const totalPoss = Math.max(0.01, st.stats.homePossessionSec + st.stats.awayPossessionSec);
    const homePossPct = Math.round((st.stats.homePossessionSec / totalPoss) * 100);
    const outcomeLabel =
      st.homeScore > st.awayScore
        ? 'VICTORY'
        : st.homeScore === st.awayScore
          ? 'DRAW'
          : 'FULL TIME';
    const outcomeColor =
      st.homeScore > st.awayScore
        ? 'text-emerald-300'
        : st.homeScore === st.awayScore
          ? 'text-amber-300'
          : 'text-rose-300';

    const rows: Array<[string, string | number]> = [
      ['Possession', `${homePossPct}% – ${100 - homePossPct}%`],
      ['Shots (On Target)', `${st.stats.teamShots} (${st.stats.teamShotsOnTarget}) · Opp ${st.stats.awayShots}`],
      ['Passes Completed', `${st.stats.teamPassesCompleted} / ${st.stats.teamPasses}`],
      ['Saves (Home / Opp)', `${st.stats.teamSaves} / ${st.stats.awaySaves}`],
      ['Tackles Won', st.stats.teamTackles],
      ['Skill Beats', st.stats.skillBeats],
      [st.wallRebounds ? 'Wall Bounces' : 'Post Hits', st.wallRebounds ? st.stats.wallBounces : st.stats.woodworkHits],
    ];

    return (
      <div className="max-w-lg mx-auto bg-slate-900/95 border border-slate-700 rounded-2xl p-5 space-y-4 shadow-2xl">
        <div className="text-center">
          <div className={`text-xs font-black tracking-widest uppercase ${outcomeColor}`}>
            {outcomeLabel} · {selectedMode.toUpperCase()} {st.inGoldenGoal ? '· GOLDEN GOAL' : ''}
          </div>
          <div className="flex items-center justify-center gap-4 mt-2">
            <span className="text-sm font-black text-white flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: st.homeTeam.primary }} />
              {st.homeTeam.shortName}
            </span>
            <span className="font-mono text-3xl font-black text-amber-300 tabular-nums">
              {st.homeScore} – {st.awayScore}
            </span>
            <span className="text-sm font-black text-white flex items-center gap-1.5">
              {st.awayTeam.shortName}
              <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: st.awayTeam.primary }} />
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between bg-slate-950/80 border border-amber-400/30 rounded-xl px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-300" />
            <div>
              <div className="text-[10px] font-bold uppercase text-amber-300">Player of the Match</div>
              <div className="text-sm font-black text-white">
                #{mvp.shirtNumber} {mvp.name} ({mvp.role})
              </div>
            </div>
          </div>
          <div className="text-right text-[11px] text-slate-300 font-mono">
            {mvp.matchGoals}G · {mvp.matchAssists}A {mvp.matchSaves > 0 ? `· ${mvp.matchSaves}SV` : ''}
          </div>
        </div>

        <div className="divide-y divide-slate-800/90 text-xs">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between py-1.5">
              <span className="text-slate-400">{label}</span>
              <span className="font-mono font-bold text-slate-100">{value}</span>
            </div>
          ))}
        </div>

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={startMatch}
            className="flex-1 min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Rematch
          </button>
          <button
            type="button"
            onClick={finishAndExit}
            className="flex-1 min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs"
          >
            Claim Rewards & Finish
          </button>
        </div>
      </div>
    );
  }

  const st = matchRef.current!;
  const activeArena = getStreetArenaSpec(st.arenaId);
  const mins = Math.floor(hudSnap.timeSec / 60);
  const secs = String(hudSnap.timeSec % 60).padStart(2, '0');

  return (
    <div className="flex flex-col gap-2 w-full max-w-5xl mx-auto select-none">
      {/* Broadcast Scoreboard */}
      <div className="flex items-center justify-between bg-slate-950/95 border border-slate-700/80 rounded-xl px-3 py-1.5">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <span className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-white">
            <span
              className="w-3 h-3 rounded-sm border border-white/40"
              style={{ backgroundColor: st.homeTeam.primary }}
            />
            {st.homeTeam.shortName}
          </span>
          <span className="px-2.5 py-0.5 rounded-md bg-slate-900 border border-slate-700 font-mono tabular-nums text-base font-black text-amber-300">
            {hudSnap.homeScore} – {hudSnap.awayScore}
          </span>
          <span className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-white">
            {st.awayTeam.shortName}
            <span
              className="w-3 h-3 rounded-sm border border-white/40"
              style={{ backgroundColor: st.awayTeam.primary }}
            />
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 text-xs text-slate-300">
          {hudSnap.inGoldenGoal ? (
            <span className="font-black text-rose-400 flex items-center gap-1 animate-pulse text-xs">
              <Flame className="w-3.5 h-3.5" />
              GOLDEN GOAL
            </span>
          ) : (
            <span
              className={`font-mono tabular-nums font-bold text-sm ${
                hudSnap.timeSec <= 15 ? 'text-amber-300 animate-pulse' : 'text-white'
              }`}
            >
              {mins}:{secs}
            </span>
          )}
          <span className="hidden md:inline text-slate-400">
            {activeArena.name} · {selectedMode.toUpperCase()} · {st.wallRebounds ? 'Walls ON' : 'Lines'} · Goals {hudSnap.userGoals}
          </span>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold border border-slate-600 flex items-center gap-1"
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{paused ? 'Resume' : 'Pause'}</span>
          </button>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-600"
          >
            Quit
          </button>
        </div>
      </div>

      {/* Playable 60fps 2.5D Street Arena */}
      <div className="relative w-full rounded-xl overflow-hidden border border-slate-700 bg-slate-950 shadow-2xl">
        <canvas
          ref={canvasRef}
          width={1040}
          height={580}
          className="w-full h-auto block max-h-[58vh] object-contain mx-auto"
        />

        {hudSnap.banner && !paused && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-lg bg-slate-950/92 border border-amber-400/80 text-amber-300 font-black text-sm tracking-wide shadow-xl">
            {hudSnap.banner}
          </div>
        )}

        {paused && (
          <div className="absolute inset-0 z-20 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md max-h-full overflow-y-auto bg-slate-900 border border-slate-700 rounded-2xl p-4 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-sky-400">
                    Street Match Paused
                  </div>
                  <div className="text-base font-black text-white">
                    {activeArena.name} ({selectedMode.toUpperCase()})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGfxPanel((v) => !v)}
                  className="min-h-[36px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-slate-100 flex items-center gap-1.5"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
                  {showGfxPanel ? 'Hide Graphics' : 'Graphics'}
                </button>
              </div>

              {showGfxPanel && <GraphicsSettingsPanel compact />}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPaused(false)}
                  className="flex-1 min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs"
                >
                  Resume Match
                </button>
                <button
                  type="button"
                  onClick={startMatch}
                  className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-xs"
                >
                  Restart
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="min-h-[44px] px-4 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 font-bold text-xs"
                >
                  Exit
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Mobile Touch + Desktop Controls Strip */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div
          className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-slate-900/90 border-2 border-slate-600/80 touch-none flex items-center justify-center shrink-0"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const rect = e.currentTarget.getBoundingClientRect();
            const cx = rect.left + rect.width * 0.5;
            const cy = rect.top + rect.height * 0.5;
            joyOriginRef.current = { id: e.pointerId, x: cx, y: cy };
            const dx = e.clientX - cx;
            const dy = e.clientY - cy;
            const dist = Math.hypot(dx, dy);
            const maxR = 36;
            const clamped = Math.min(maxR, dist);
            const nx = dist > 2 ? (dx / dist) * (clamped / maxR) : 0;
            const ny = dist > 2 ? (dy / dist) * (clamped / maxR) : 0;
            joyVecRef.current = { x: nx, y: ny };
            setJoyVisual({ x: nx * maxR, y: ny * maxR });
          }}
          onPointerMove={(e) => {
            if (!joyOriginRef.current || joyOriginRef.current.id !== e.pointerId) return;
            const dx = e.clientX - joyOriginRef.current.x;
            const dy = e.clientY - joyOriginRef.current.y;
            const dist = Math.hypot(dx, dy);
            const maxR = 36;
            const clamped = Math.min(maxR, dist);
            const nx = dist > 2 ? (dx / dist) * (clamped / maxR) : 0;
            const ny = dist > 2 ? (dy / dist) * (clamped / maxR) : 0;
            joyVecRef.current = { x: nx, y: ny };
            setJoyVisual({ x: nx * maxR, y: ny * maxR });
          }}
          onPointerUp={() => {
            joyOriginRef.current = null;
            joyVecRef.current = { x: 0, y: 0 };
            setJoyVisual({ x: 0, y: 0 });
          }}
          onPointerCancel={() => {
            joyOriginRef.current = null;
            joyVecRef.current = { x: 0, y: 0 };
            setJoyVisual({ x: 0, y: 0 });
          }}
        >
          <div className="w-9 h-9 rounded-full border border-slate-700/70 pointer-events-none" />
          <div
            style={{ transform: `translate(${joyVisual.x}px, ${joyVisual.y}px)` }}
            className="absolute w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-sky-400/90 border-2 border-white shadow-lg pointer-events-none"
          />
        </div>

        <div className="hidden md:block text-center text-[11px] text-slate-400 leading-relaxed">
          <div className="font-semibold text-slate-200">
            {selectedMode.toUpperCase()} Street Controls · Hold Shoot to Charge Power
          </div>
          <div>WASD: Move · X: Pass/Switch · Q: Through · E: Skill Burst · Space: Shoot/Tackle · Shift: Sprint</div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onPointerDown={() => {
              inputRef.current.skillQueued = true;
            }}
            className={`w-12 h-12 sm:w-13 sm:h-13 rounded-full active:scale-95 font-black text-[10px] border-2 shadow-lg touch-none flex flex-col items-center justify-center ${
              hudSnap.skillReady
                ? 'bg-cyan-400 text-slate-950 border-cyan-100'
                : 'bg-slate-800 text-slate-400 border-slate-600'
            }`}
          >
            <Zap className="w-3.5 h-3.5 -mb-0.5" />
            SKILL
          </button>
          <button
            type="button"
            onPointerDown={() => {
              inputRef.current.sprint = true;
            }}
            onPointerUp={() => {
              inputRef.current.sprint = false;
            }}
            onPointerLeave={() => {
              inputRef.current.sprint = false;
            }}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-amber-500/90 active:scale-95 text-slate-950 font-black text-[10px] border-2 border-amber-200 shadow-lg touch-none"
          >
            SPRINT
          </button>
          <button
            type="button"
            onPointerDown={() => {
              inputRef.current.passQueued = true;
            }}
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-sky-500 active:scale-95 text-slate-950 font-black text-[11px] border-2 border-sky-200 shadow-lg touch-none"
          >
            PASS
          </button>
          <button
            type="button"
            onPointerDown={() => {
              const stNow = matchRef.current;
              const ctrl = stNow?.players.find((p) => p.id === stNow.controlledPlayerId);
              if (stNow && ctrl && stNow.ball.ownerId === ctrl.id) {
                inputRef.current.shootCharging = true;
                inputRef.current.shootChargeSec = 0;
              } else {
                inputRef.current.shootReleaseQueued = true;
                inputRef.current.shootReleasePower = 0.5;
              }
            }}
            onPointerUp={() => {
              if (inputRef.current.shootCharging) {
                inputRef.current.shootReleasePower = Math.min(
                  1,
                  0.35 + inputRef.current.shootChargeSec * 1.15
                );
                inputRef.current.shootReleaseQueued = true;
                inputRef.current.shootCharging = false;
                inputRef.current.shootChargeSec = 0;
              }
            }}
            onPointerLeave={() => {
              if (inputRef.current.shootCharging) {
                inputRef.current.shootReleasePower = Math.min(
                  1,
                  0.35 + inputRef.current.shootChargeSec * 1.15
                );
                inputRef.current.shootReleaseQueued = true;
                inputRef.current.shootCharging = false;
                inputRef.current.shootChargeSec = 0;
              }
            }}
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-emerald-500 active:scale-95 text-slate-950 font-black text-[11px] border-2 border-emerald-200 shadow-lg touch-none"
          >
            SHOOT
          </button>
        </div>
      </div>
    </div>
  );
};
